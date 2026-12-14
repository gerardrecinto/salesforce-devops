/* Release planner for large Salesforce changes. No dependencies, Node and browser.
   Takes a change list (git name-status) and returns deploy waves, test shards and a review lane.
   Platform limits (Metadata API): 10,000 files and 600 MB uncompressed per deployment. Docs can change them.
   Everything else here (wave order, target wave size, shard count) is a design choice with a stated cost. */
(function (root, factory) {
    if (typeof module === 'object' && module.exports)
        module.exports = factory(require('./lanegate.js'));
    else root.Release = factory(root.LaneGate);
})(typeof self !== 'undefined' ? self : this, function (LaneGate) {
    const LIMITS = { files: 10000, bytes: 600 * 1024 * 1024 };

    /* Wave order: what other metadata depends on goes first. Each wave is validated on its own. */
    const WAVES = [
        {
            id: 'schema',
            label: 'Schema',
            why: 'objects, fields, labels and settings that code and flows point at'
        },
        {
            id: 'code',
            label: 'Code',
            why: 'Apex classes and triggers with their tests'
        },
        {
            id: 'ui',
            label: 'UI',
            why: 'Lightning components, pages and static resources'
        },
        {
            id: 'automation',
            label: 'Automation',
            why: 'flows and workflow rules that run on revenue data'
        },
        {
            id: 'other',
            label: 'Other',
            why: 'metadata types with no stronger ordering rule'
        },
        {
            id: 'access',
            label: 'Access',
            why: 'permission sets, profiles and sharing, last so they can name everything above'
        },
        {
            id: 'destructive',
            label: 'Deletes',
            why: 'removed after the new code is live, as a post-destructive change'
        }
    ];
    const RULES = [
        [
            /\/default\/(objects|labels|customMetadata|globalValueSets|standardValueSets|customPermissions)\//,
            'schema'
        ],
        [/\/default\/(classes|triggers)\//, 'code'],
        [
            /\/default\/(lwc|aura|flexipages|staticresources|tabs|applications|layouts)\//,
            'ui'
        ],
        [/\/default\/(flows|workflows|flowDefinitions)\//, 'automation'],
        [
            /\/default\/(permissionsets|profiles|sharingRules|permissionsetgroups)\//,
            'access'
        ]
    ];

    function waveOf(path) {
        for (const [re, id] of RULES) if (re.test(path)) return id;
        return 'other';
    }

    /* Parse git diff --name-status text. R100 old new becomes a delete plus an add. */
    function parseNameStatus(text) {
        const out = [];
        for (const raw of String(text).split('\n')) {
            const line = raw.trim();
            if (!line) continue;
            const p = line.split(/\t+/);
            const s = p[0][0];
            if (s === 'R' || s === 'C') {
                if (s === 'R') out.push({ status: 'D', path: p[1] });
                out.push({ status: 'A', path: p[2] });
            } else if (p.length >= 2) out.push({ status: s, path: p[1] });
        }
        return out;
    }

    /* Split a list into chunks that stay under both caps. Keeps order. */
    function chunk(items, maxFiles, maxBytes) {
        const out = [];
        let cur = [];
        let bytes = 0;
        for (const it of items) {
            const b = it.bytes || 0;
            if (
                cur.length &&
                (cur.length >= maxFiles || bytes + b > maxBytes)
            ) {
                out.push(cur);
                cur = [];
                bytes = 0;
            }
            cur.push(it);
            bytes += b;
        }
        if (cur.length) out.push(cur);
        return out;
    }

    /* Greedy longest-first assignment of tests to shards. Minimizes the slowest shard. */
    function shardTests(tests, shards) {
        const n = Math.max(1, Math.min(shards, tests.length || 1));
        const bins = Array.from({ length: n }, () => ({ tests: [], load: 0 }));
        const sorted = tests
            .slice()
            .sort((a, b) => b.cost - a.cost || (a.name < b.name ? -1 : 1));
        for (const t of sorted) {
            let best = bins[0];
            for (const b of bins) if (b.load < best.load) best = b;
            best.tests.push(t.name);
            best.load += t.cost;
        }
        const serial = tests.reduce((a, t) => a + t.cost, 0);
        const slowest = Math.max(0, ...bins.map((b) => b.load));
        return {
            shards: bins,
            serial,
            slowest,
            speedup: slowest ? serial / slowest : 1
        };
    }

    /* opts: targetFiles (wave size goal), shards, critical (test names that always run), costOf(name) */
    function planRelease(changes, opts) {
        const o = Object.assign(
            { targetFiles: 2500, shards: 4, critical: [], limits: LIMITS },
            opts || {}
        );
        const target = Math.min(o.targetFiles, o.limits.files);
        const buckets = {};
        WAVES.forEach((w) => (buckets[w.id] = []));
        const tests = new Set(o.critical);
        const seen = new Set();
        for (const c of changes) {
            const key = c.status + ' ' + c.path;
            if (seen.has(key)) continue;
            seen.add(key);
            const id = c.status === 'D' ? 'destructive' : waveOf(c.path);
            buckets[id].push({
                path: c.path,
                status: c.status,
                bytes: c.bytes || 0
            });
            const m = c.path.match(/\/classes\/([^/]+?)(Test)?\.cls$/);
            if (m && c.status !== 'D') tests.add(m[1] + 'Test');
        }
        const waves = [];
        for (const w of WAVES) {
            const items = buckets[w.id];
            if (!items.length) continue;
            const parts = chunk(items, target, o.limits.bytes);
            parts.forEach((p, i) =>
                waves.push({
                    id: w.id,
                    label:
                        w.label +
                        (parts.length > 1
                            ? ' ' + (i + 1) + '/' + parts.length
                            : ''),
                    why: w.why,
                    files: p.length,
                    paths: p.map((x) => x.path),
                    post: w.id === 'destructive'
                })
            );
        }
        const testList = [...tests].map((name) => ({
            name,
            cost: o.costOf ? o.costOf(name) : 1
        }));
        const sharded = shardTests(testList, o.shards);
        const total = changes.length;
        const overPlatform = waves.filter(
            (w) => w.files > o.limits.files
        ).length;
        const plan = {
            files: total,
            waves,
            tests: {
                count: testList.length,
                serial: sharded.serial,
                slowest: sharded.slowest,
                speedup: sharded.speedup,
                shards: sharded.shards.map((s) => ({
                    tests: s.tests,
                    load: s.load
                }))
            },
            limits: {
                files: o.limits.files,
                bytes: o.limits.bytes,
                targetFiles: target,
                overPlatform
            }
        };
        if (LaneGate && o.policy) {
            const files = changes
                .filter((c) => c.status !== 'D')
                .map((c) => c.path);
            const deleted = changes
                .filter((c) => c.status === 'D')
                .map((c) => c.path);
            plan.lane = LaneGate.classify(
                {
                    id: o.id || 'RELEASE',
                    author: o.author || 'unknown',
                    authorType: o.authorType || 'human',
                    files,
                    deleted,
                    lines: o.lines || 0
                },
                o.policy,
                o.freeze
            );
        }
        return plan;
    }

    /* Deterministic synthetic diff for the scale demo and the benchmark. Not real org data. */
    function syntheticDiff(n, seed) {
        let s = seed || 7;
        const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
        const mix = [
            ['objects/Acct__c/fields/F', '.field-meta.xml', 0.3],
            ['classes/Svc', '.cls', 0.2],
            ['classes/Svc', 'Test.cls', 0.1],
            ['lwc/cmp', '/cmp.js', 0.15],
            ['flows/Flow', '.flow-meta.xml', 0.07],
            ['permissionsets/PS', '.permissionset-meta.xml', 0.05],
            ['labels/L', '.labels-meta.xml', 0.08],
            ['layouts/Lay', '.layout-meta.xml', 0.05]
        ];
        const out = [];
        for (let i = 0; i < n; i++) {
            let r = rnd(),
                k = 0;
            while (k < mix.length - 1 && r > mix[k][2]) {
                r -= mix[k][2];
                k++;
            }
            const m = mix[k];
            const status = rnd() < 0.04 ? 'D' : rnd() < 0.5 ? 'M' : 'A';
            out.push({
                status,
                path: 'core/main/default/' + m[0] + i + m[1],
                bytes: 2000 + Math.floor(rnd() * 20000)
            });
        }
        return out;
    }

    return {
        LIMITS,
        WAVES,
        waveOf,
        parseNameStatus,
        planRelease,
        shardTests,
        syntheticDiff
    };
});
