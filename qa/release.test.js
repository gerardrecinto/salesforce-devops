'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const Release = require('../site/release.js');
const policy = require('../config/lane-policy.json');
const envs = require('../config/environments.json');
const root = path.join(__dirname, '..');

const f = (status, p) => ({ status, path: 'core/main/default/' + p });

test('waves follow dependency order and deletes come last', () => {
    const plan = Release.planRelease([
        f('M', 'permissionsets/A.permissionset-meta.xml'),
        f('M', 'flows/F.flow-meta.xml'),
        f('M', 'lwc/c/c.js'),
        f('M', 'classes/Svc.cls'),
        f('A', 'objects/Acct__c/fields/X.field-meta.xml'),
        f('D', 'classes/Old.cls')
    ]);
    assert.deepStrictEqual(
        plan.waves.map((w) => w.id),
        ['schema', 'code', 'ui', 'automation', 'access', 'destructive']
    );
    assert.strictEqual(plan.waves[5].post, true);
});

test('a wave never passes the target size and nothing is lost or repeated', () => {
    const d = Release.syntheticDiff(9000);
    const plan = Release.planRelease(d, { targetFiles: 1000 });
    plan.waves.forEach((w) => assert.ok(w.files <= 1000));
    assert.strictEqual(
        plan.waves.reduce((a, w) => a + w.files, 0),
        9000
    );
    const all = plan.waves.flatMap((w) => w.paths);
    assert.strictEqual(new Set(all).size, all.length);
});

test('the platform file limit caps a wave even when the target is larger', () => {
    const plan = Release.planRelease(Release.syntheticDiff(25000), {
        targetFiles: 50000
    });
    plan.waves.forEach((w) => assert.ok(w.files <= Release.LIMITS.files));
    assert.strictEqual(plan.limits.targetFiles, 10000);
});

test('the byte cap splits a wave', () => {
    const big = Array.from({ length: 10 }, (_, i) => ({
        status: 'M',
        path: 'core/main/default/classes/C' + i + '.cls',
        bytes: 100 * 1024 * 1024
    }));
    const plan = Release.planRelease(big, { targetFiles: 100 });
    assert.ok(plan.waves.length >= 2);
});

test('test shards balance load and keep every test once', () => {
    const tests = Array.from({ length: 40 }, (_, i) => ({
        name: 'T' + i,
        cost: 1 + (i % 7)
    }));
    const r = Release.shardTests(tests, 4);
    assert.strictEqual(r.shards.flatMap((s) => s.tests).length, 40);
    assert.ok(
        r.slowest <= r.serial / 4 + 7,
        'slowest shard is close to the ideal'
    );
    assert.ok(r.speedup > 3.5);
});

test('changed classes pull in their test class and a renamed file is delete plus add', () => {
    const plan = Release.planRelease(
        Release.parseNameStatus(
            'M\tcore/main/default/classes/Svc.cls\nR100\tui/a/classes/Old.cls\tui/a/classes/New.cls'
        )
    );
    assert.ok(plan.files === 3);
    assert.ok(plan.tests.count === 2);
    assert.ok(plan.waves.some((w) => w.id === 'destructive'));
});

test('lane comes from the same rules as lane-gate', () => {
    const lane = (p, type) =>
        Release.planRelease([f('M', p)], {
            policy,
            authorType: type || 'agent'
        }).lane.lane;
    assert.strictEqual(lane('lwc/c/c.js'), 'agentic');
    assert.strictEqual(lane('classes/Svc.cls'), 'ai-assisted');
    assert.strictEqual(lane('flows/F.flow-meta.xml'), 'ai-assisted');
    assert.strictEqual(
        lane('permissionsets/P.permissionset-meta.xml'),
        'human-in-the-loop'
    );
    const wf = Release.planRelease(
        [{ status: 'M', path: '.github/workflows/x.yml' }],
        { policy }
    ).lane;
    assert.strictEqual(wf.lane, 'human-in-the-loop');
    assert.ok(wf.gates.includes('business-signoff'));
});

test('planning 10,000 files takes well under a second, 100,000 under five', () => {
    const d = Release.syntheticDiff(10000);
    let t = process.hrtime.bigint();
    Release.planRelease(d, { policy, shards: 8 });
    const ms = Number(process.hrtime.bigint() - t) / 1e6;
    assert.ok(ms < 1000, '10k took ' + ms + ' ms');
    const d2 = Release.syntheticDiff(100000);
    t = process.hrtime.bigint();
    Release.planRelease(d2, { policy });
    assert.ok(Number(process.hrtime.bigint() - t) / 1e6 < 5000);
});

test('the plan is deterministic', () => {
    const a = JSON.stringify(
        Release.planRelease(Release.syntheticDiff(3000, 5))
    );
    const b = JSON.stringify(
        Release.planRelease(Release.syntheticDiff(3000, 5))
    );
    assert.strictEqual(a, b);
});

test('environment path ends at production and every step names its gates', () => {
    assert.strictEqual(envs.path[envs.path.length - 1].kind, 'production');
    envs.path.forEach((e) => assert.ok(e.gates.length > 0 && e.who));
});

test('CLI reads name-status from a file and reports the lane', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rp-'));
    const file = path.join(dir, 'd.txt');
    fs.writeFileSync(
        file,
        'M\tcore/main/default/permissionsets/P.permissionset-meta.xml\nM\tcore/main/default/classes/Svc.cls\n'
    );
    const r = spawnSync(
        'node',
        [
            path.join(root, 'scripts/release-plan.js'),
            '--name-status',
            file,
            '--author-type',
            'agent'
        ],
        { encoding: 'utf8' }
    );
    assert.strictEqual(r.status, 0, r.stderr);
    assert.match(r.stdout, /Lane: human-in-the-loop/);
    assert.match(r.stdout, /Access: 1 files/);
    const j = spawnSync(
        'node',
        [
            path.join(root, 'scripts/release-plan.js'),
            '--name-status',
            file,
            '--json'
        ],
        { encoding: 'utf8' }
    );
    assert.strictEqual(JSON.parse(j.stdout).files, 2);
});

test('CLI says what to do when the base ref is missing', () => {
    const r = spawnSync(
        'node',
        [path.join(root, 'scripts/release-plan.js'), '--base', 'no-such-ref'],
        { encoding: 'utf8', cwd: root }
    );
    assert.strictEqual(r.status, 65);
    assert.match(r.stderr, /git fetch/);
});

test('site copies of the config and the lane-gate core match the source', () => {
    for (const [a, b] of [
        ['config/environments.json', 'site/environments.json'],
        ['config/lane-policy.json', 'site/lane-policy.json']
    ]) {
        assert.strictEqual(
            fs.readFileSync(path.join(root, a), 'utf8'),
            fs.readFileSync(path.join(root, b), 'utf8'),
            a + ' differs from ' + b
        );
    }
});

test('GitHub workflow files are not mistaken for Salesforce workflow rules', () => {
    const plan = Release.planRelease(
        [{ status: 'M', path: '.github/workflows/ci.yml' }],
        { policy }
    );
    assert.deepStrictEqual(
        plan.waves.map((w) => w.id),
        ['other']
    );
    assert.ok(
        !plan.lane.reasons.some((r) => r.startsWith('revenue-automation'))
    );
});
