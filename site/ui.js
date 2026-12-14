/* Site effects. Needs anime.js, release.js and lanegate.js. Every effect is skipped under prefers-reduced-motion. */
(function () {
    'use strict';
    const A = window.anime;
    const R = window.Release;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const NS = 'http://www.w3.org/2000/svg';
    const $ = (s, r) => (r || document).querySelector(s);
    const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
    const el = (t, a) => {
        const e = document.createElementNS(NS, t);
        Object.keys(a || {}).forEach((k) => e.setAttribute(k, a[k]));
        return e;
    };
    const fmt = (n) => Math.round(n).toLocaleString('en-US');
    const animate = (t, o) => (t && t.length === 0 ? null : A.animate(t, o));

    /* number ticker: counts up when it scrolls into view */
    function ticker(node, to, dec, suffix) {
        const set = (v) =>
            (node.textContent =
                (dec ? v.toFixed(dec) : fmt(v)) + (suffix || ''));
        if (reduce) return set(to);
        set(0);
        const io = new IntersectionObserver(
            (es) =>
                es.forEach((e) => {
                    if (!e.isIntersecting) return;
                    io.disconnect();
                    const o = { v: 0 };
                    A.animate(o, {
                        v: to,
                        duration: 1800,
                        ease: 'outExpo',
                        onUpdate: () => set(o.v)
                    });
                }),
            { threshold: 0.5 }
        );
        io.observe(node);
    }

    /* animated beams: a gradient that travels along each path */
    function beams() {
        const host = $('#beams');
        if (!host) return;
        const W = 960,
            H = 200;
        const svg = el('svg', {
            viewBox: '0 0 ' + W + ' ' + H,
            class: 'ui-beams',
            role: 'img',
            'aria-label':
                'A pull request from a human or an agent is classified into a lane, validated in waves, signed off, and deployed to production.'
        });
        const defs = el('defs');
        svg.appendChild(defs);
        const nodes = [
            ['Pull request', 'human or agent', 90],
            ['Classify', 'lane by risk', 285],
            ['Validate', 'ordered waves', 480],
            ['Sign-off', 'business gate', 675],
            ['Production', 'quick deploy', 870]
        ];
        const link = (x1, y1, x2, y2, bend, i) => {
            const d =
                'M' +
                x1 +
                ' ' +
                y1 +
                ' C ' +
                (x1 + 70) +
                ' ' +
                (y1 + bend) +
                ', ' +
                (x2 - 70) +
                ' ' +
                (y2 + bend) +
                ', ' +
                x2 +
                ' ' +
                y2;
            svg.appendChild(
                el('path', {
                    d,
                    fill: 'none',
                    stroke: 'currentColor',
                    'stroke-opacity': 0.18,
                    'stroke-width': 2,
                    'stroke-linecap': 'round'
                })
            );
            const g = el('linearGradient', {
                id: 'bg' + i,
                gradientUnits: 'userSpaceOnUse',
                x1: x1 - 140,
                x2: x1,
                y1: 0,
                y2: 0
            });
            [
                ['0', '#06b6d4', 0],
                ['.5', '#06b6d4', 1],
                ['1', '#7c3aed', 0]
            ].forEach((s) =>
                g.appendChild(
                    el('stop', {
                        offset: s[0],
                        'stop-color': s[1],
                        'stop-opacity': s[2]
                    })
                )
            );
            defs.appendChild(g);
            svg.appendChild(
                el('path', {
                    d,
                    fill: 'none',
                    stroke: 'url(#bg' + i + ')',
                    'stroke-width': 3,
                    'stroke-linecap': 'round'
                })
            );
            if (!reduce)
                A.animate(g, {
                    x1: [x1 - 160, x2],
                    x2: [x1, x2 + 160],
                    duration: 2400,
                    delay: i * 500,
                    loop: true,
                    loopDelay: 800,
                    ease: 'inOutSine'
                });
        };
        nodes.forEach((n, i) => {
            if (i < nodes.length - 1)
                link(n[2] + 60, 118, nodes[i + 1][2] - 60, 118, 0, i);
        });
        link(480, 40, 480, 96, 0, 9);
        const place = (x, y) => {
            const o = el('g', { transform: 'translate(' + x + ' ' + y + ')' });
            const i = el('g', { class: 'ui-node' });
            o.appendChild(i);
            svg.appendChild(o);
            return i;
        };
        const agent = place(480, 22);
        agent.innerHTML =
            '<rect x="-70" y="-18" width="140" height="36" rx="18"/><text y="5" text-anchor="middle">Agent drafts</text>';
        const pills = nodes.map((n) => {
            const g = place(n[2], 118);
            g.innerHTML =
                '<rect x="-60" y="-26" width="120" height="52" rx="14"/><text y="-3" text-anchor="middle">' +
                n[0] +
                '</text><text y="14" text-anchor="middle" style="font-weight:400;font-size:11px;fill:var(--mute)">' +
                n[1] +
                '</text>';
            return g;
        });
        host.appendChild(svg);
        if (!reduce) {
            A.animate(pills.concat([agent]), {
                opacity: [0, 1],
                translateY: [18, 0],
                duration: 800,
                delay: A.stagger(120, { start: 500 }),
                ease: 'outBack'
            });
        }
    }

    function ticks() {
        const d = R.syntheticDiff(10000);
        const runs = [];
        for (let i = 0; i < 3; i++) {
            const t = performance.now();
            R.planRelease(d, { shards: 8 });
            runs.push(performance.now() - t);
        }
        runs.sort((x, y) => x - y);
        const ms = Math.max(1, runs[1]);
        const cells = [
            [
                10000,
                0,
                '',
                'files per Metadata API deployment, the platform limit'
            ],
            [
                R.WAVES.length,
                0,
                '',
                'ordered deploy waves, each validated on its own'
            ],
            [3, 0, '', 'review lanes: agentic, ai-assisted, human-in-the-loop'],
            [
                ms,
                ms < 10 ? 1 : 0,
                ' ms',
                'to plan a 10,000 file release, median of 3 runs in this tab'
            ]
        ];
        const host = $('#ticks');
        host.innerHTML = cells
            .map(
                (c) =>
                    '<div class="ui-tick"><b>0</b><span>' +
                    c[3] +
                    '</span></div>'
            )
            .join('');
        $$('.ui-tick b', host).forEach((b, i) =>
            ticker(b, cells[i][0], cells[i][1], cells[i][2])
        );
    }

    /* spotlight: radial glow follows the pointer */
    function spotlight() {
        document.addEventListener(
            'pointermove',
            (e) => {
                const c = e.target.closest && e.target.closest('.ui-card');
                if (!c) return;
                const r = c.getBoundingClientRect();
                c.style.setProperty('--mx', e.clientX - r.left + 'px');
                c.style.setProperty('--my', e.clientY - r.top + 'px');
            },
            { passive: true }
        );
    }

    /* bento grid */
    function bento() {
        const host = $('#bento');
        const cards = [
            [
                'w4 ui-beamed',
                'Plan a release of any size',
                'Deploy in dependency-ordered waves, each under the Metadata API file limit and validated on its own. A failure points at one wave, not a 10,000 file blob.',
                'bar'
            ],
            [
                '',
                'Delta validation',
                'Only the changed files go to the org. Deletes and renames become a post-destructive change.',
                'lines'
            ],
            [
                '',
                'Risk lanes',
                'A permission set and a label fix should not take the same path. Agents and humans share one set of rules.',
                'lanes'
            ],
            [
                '',
                'Evidence, not screenshots',
                'Every step lands in a hash-chained ledger. Edit one entry and verification fails from that point on.',
                'chain'
            ],
            [
                '',
                'Agent-safe by default',
                'Deny by default. Agents draft and validate in a sandbox. They never approve, deploy to production or edit their own rules.',
                'perm'
            ],
            [
                'w3',
                'One path to production',
                'Scratch org, dev sandbox, integration, UAT, production. Each step names who acts and which gate it passes.',
                'env'
            ],
            [
                'w3',
                'Checked in CI',
                'Planner, lint, lane rules and a scale test run on every push with no org. A separate job validates against a sandbox when you turn it on.',
                'tests'
            ]
        ];
        host.innerHTML = cards
            .map(
                (c) =>
                    '<div class="ui-card ui-reveal ' +
                    c[0] +
                    '"><h3>' +
                    c[1] +
                    '</h3><p>' +
                    c[2] +
                    '</p><div class="ui-viz" data-v="' +
                    c[3] +
                    '"></div></div>'
            )
            .join('');
        const WC = [
            '#0ea5e9',
            '#22c55e',
            '#a855f7',
            '#f59e0b',
            '#ef4444',
            '#64748b'
        ];
        const build = {
            bar: (v) => {
                v.innerHTML =
                    '<div class="uv-bar">' +
                    [22, 30, 18, 10, 12, 8]
                        .map(
                            (w, i) =>
                                '<i style="width:' +
                                w +
                                '%;background:' +
                                WC[i] +
                                '"></i>'
                        )
                        .join('') +
                    '</div>';
                return () =>
                    animate($$('i', v), {
                        scaleX: [0, 1],
                        transformOrigin: '0% 50%',
                        duration: 900,
                        delay: A.stagger(110),
                        ease: 'outExpo'
                    });
            },
            lines: (v) => {
                v.innerHTML =
                    '<div class="uv-lines"><i class="on" style="width:82%"></i><i style="width:60%"></i><i class="on" style="width:74%"></i><i class="del" style="width:48%"></i><i style="width:66%"></i></div>';
                return () =>
                    animate($$('i', v), {
                        opacity: [0, 1],
                        translateX: [-20, 0],
                        duration: 600,
                        delay: A.stagger(90),
                        ease: 'outExpo'
                    });
            },
            lanes: (v) => {
                v.innerHTML =
                    '<svg viewBox="0 0 220 84" width="100%" height="84"><path d="M10 42 C60 42 70 12 120 12 L210 12" stroke="#22c55e" fill="none" stroke-width="2"/><path d="M10 42 L210 42" stroke="#f59e0b" fill="none" stroke-width="2"/><path d="M10 42 C60 42 70 72 120 72 L210 72" stroke="#ef4444" fill="none" stroke-width="2"/><circle class="d" r="4" fill="#22c55e"/><circle class="d" r="4" fill="#f59e0b"/><circle class="d" r="4" fill="#ef4444"/></svg>';
                const ps = $$('path', v),
                    ds = $$('.d', v);
                return () =>
                    ds.forEach((d, i) =>
                        A.animate(
                            d,
                            Object.assign({}, A.svg.createMotionPath(ps[i]), {
                                duration: [1800, 3000, 4600][i],
                                ease: 'linear',
                                loop: true
                            })
                        )
                    );
            },
            chain: (v) => {
                const hs = [
                    '#0ea5e9',
                    '#22c55e',
                    '#a855f7',
                    '#f59e0b',
                    '#ef4444'
                ];
                v.innerHTML =
                    '<div class="uv-chain">' +
                    hs
                        .map(
                            (c, i) =>
                                '<b style="background:' +
                                c +
                                '"></b>' +
                                (i < 4 ? '<u></u>' : '')
                        )
                        .join('') +
                    '</div>';
                return () =>
                    animate($$('b', v), {
                        scale: [0, 1],
                        duration: 600,
                        delay: A.stagger(120),
                        ease: 'outBack'
                    });
            },
            perm: (v) => {
                v.innerHTML =
                    '<div class="uv-perm"><span><em class="ok">allow</em>open_pr</span><span><em class="ok">allow</em>run_validate (scratch org)</span><span><em class="no">deny</em>deploy_prod</span><span><em class="no">deny</em>edit_policy</span></div>';
                return () =>
                    animate($$('span', v), {
                        opacity: [0, 1],
                        translateY: [8, 0],
                        duration: 500,
                        delay: A.stagger(130),
                        ease: 'outExpo'
                    });
            },
            env: (v) => {
                v.innerHTML =
                    '<div class="uv-env"><b></b><u></u><b></b><u></u><b></b><u></u><b></b><u></u><b style="background:#dc2626"></b></div>';
                return () => {
                    const b = $$('b', v);
                    animate(b, {
                        scale: [0.4, 1],
                        duration: 500,
                        delay: A.stagger(220),
                        ease: 'outBack'
                    });
                    A.animate(b, {
                        backgroundColor: ['#94a3b8', '#06b6d4', '#94a3b8'],
                        duration: 1400,
                        delay: A.stagger(220, { start: 1400 }),
                        loop: true,
                        loopDelay: 1800
                    });
                };
            },
            tests: (v) => {
                v.innerHTML =
                    '<div class="uv-lines"><i class="on" style="width:100%"></i><i class="on" style="width:100%"></i><i class="on" style="width:100%"></i><i style="width:100%"></i></div>';
                return () =>
                    animate($$('i', v), {
                        width: ['0%', '100%'],
                        duration: 900,
                        delay: A.stagger(160),
                        ease: 'outExpo'
                    });
            }
        };
        const plays = new Map();
        $$('.ui-viz', host).forEach((v) => plays.set(v, build[v.dataset.v](v)));
        const io = new IntersectionObserver(
            (es) =>
                es.forEach((e) => {
                    if (!e.isIntersecting) return;
                    io.unobserve(e.target);
                    const v = $('.ui-viz', e.target);
                    if (!reduce) plays.get(v)();
                }),
            { threshold: 0.3 }
        );
        $$('.ui-card', host).forEach((c) => io.observe(c));
    }

    /* scale lab: real planner, synthetic diff */
    function scaleLab() {
        const host = $('#scale-root');
        const COL = {
            schema: '#0ea5e9',
            code: '#22c55e',
            ui: '#a855f7',
            automation: '#f59e0b',
            other: '#64748b',
            access: '#ef4444',
            destructive: '#6b7280'
        };
        host.innerHTML =
            '<div class="sc"><div class="sc-top"><div class="sc-n" id="scN">10,000</div><input id="scR" type="range" min="2" max="5" step="any" value="4" aria-label="Files changed in the release"><div class="chips" id="scP"></div></div>' +
            '<div class="row" style="display:flex;gap:14px;flex-wrap:wrap;margin:12px 0;font-size:14px"><label>Wave size target <select id="scT"><option>1000</option><option selected>2500</option><option>5000</option><option>10000</option></select></label><label>Test shards <select id="scS"><option>1</option><option>4</option><option selected>8</option><option>16</option></select></label></div>' +
            '<div id="scW" aria-live="polite"></div><div class="sc-stats" id="scX"></div>' +
            '<p class="sc-note">The diff is synthetic and generated in this tab (same mix every time). The planner is the same <code>site/release.js</code> that <code>scripts/release-plan.js</code> runs in CI. Platform limit: 10,000 files and 600 MB uncompressed per deployment, per <a href="https://developer.salesforce.com/docs/platform/api-metadata/guide/file-based-zip-file.html">the Metadata API docs</a>, which can change them. The wave size target is a design choice: smaller waves isolate a failure better and cost more deploys. Test cost is assumed equal per test, so the speedup is an estimate.</p></div>';
        const rng = $('#scR'),
            tgt = $('#scT'),
            shd = $('#scS');
        let last = [];
        const diffs = {};
        function run() {
            const n = Math.round(Math.pow(10, +rng.value));
            $('#scN').textContent = fmt(n);
            diffs[n] = diffs[n] || R.syntheticDiff(n);
            const t = performance.now();
            const plan = R.planRelease(diffs[n], {
                targetFiles: +tgt.value,
                shards: +shd.value,
                policy: window.__lanePolicy
            });
            const ms = performance.now() - t;
            const groups = [];
            plan.waves.forEach((x) => {
                const g = groups[groups.length - 1];
                if (g && g.id === x.id) g.parts.push(x.files);
                else
                    groups.push({
                        id: x.id,
                        label: x.label.replace(/ \d+\/\d+$/, ''),
                        post: x.post,
                        parts: [x.files]
                    });
            });
            const w = $('#scW');
            w.innerHTML = groups
                .map(
                    (g) =>
                        '<div class="sc-wave"><span>' +
                        g.label +
                        (g.post ? ' (after)' : '') +
                        '</span><div class="t" style="background:transparent;display:flex;gap:3px">' +
                        g.parts
                            .map(
                                (f) =>
                                    '<i style="position:static;flex:' +
                                    f +
                                    ' 1 0;background:' +
                                    COL[g.id] +
                                    ';height:16px;border-radius:5px"></i>'
                            )
                            .join('') +
                        '</div><small>' +
                        fmt(g.parts.reduce((a, b) => a + b, 0)) +
                        ' in ' +
                        g.parts.length +
                        '</small></div>'
                )
                .join('');
            if (!reduce)
                A.animate($$('.sc-wave .t i', w), {
                    scaleX: [0, 1],
                    transformOrigin: '0% 50%',
                    duration: 600,
                    delay: A.stagger(25),
                    ease: 'outExpo'
                });
            const groupCount = groups.length;
            const lane = plan.lane ? plan.lane.lane : 'n/a';
            $('#scX').innerHTML = [
                [
                    plan.waves.length,
                    'deploys in ' + groupCount + ' dependency groups'
                ],
                [
                    (ms < 10 ? ms.toFixed(1) : fmt(ms)) + ' ms',
                    'to plan, measured now'
                ],
                [
                    plan.tests.speedup.toFixed(1) + 'x',
                    'estimated test speedup, ' +
                        plan.tests.shards.length +
                        ' shards'
                ],
                [lane, 'review lane (permission sets are in the mix)']
            ]
                .map(
                    (c) =>
                        '<div><b>' +
                        c[0] +
                        '</b><span>' +
                        c[1] +
                        '</span></div>'
                )
                .join('');
        }
        [1000, 10000, 50000, 100000].forEach((n) => {
            const b = document.createElement('button');
            b.className = 'chip';
            b.textContent = fmt(n);
            b.onclick = () => {
                rng.value = Math.log10(n);
                run();
            };
            $('#scP').appendChild(b);
        });
        let raf;
        rng.addEventListener('input', () => {
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(run);
        });
        tgt.onchange = shd.onchange = run;
        run();
    }

    /* environment path */
    function envPath(envs) {
        const host = $('#env-root');
        host.innerHTML =
            '<div class="ep" id="epN"></div><div class="ep-line"><i id="epL"></i></div><div class="ep-detail" id="epD" aria-live="polite"></div>';
        const nodes = envs.path.map((e, i) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ep-node' + (e.kind === 'production' ? ' prod' : '');
            b.setAttribute('aria-pressed', i === 0);
            b.innerHTML = '<b>' + e.label + '</b><span>' + e.who + '</span>';
            $('#epN').appendChild(b);
            return b;
        });
        let user = false,
            cur = 0;
        function show(i) {
            cur = i;
            const e = envs.path[i];
            nodes.forEach((n, k) => n.setAttribute('aria-pressed', k === i));
            $('#epD').innerHTML =
                '<b>' +
                e.label +
                '</b>: ' +
                e.note +
                '.<br>Gates: ' +
                e.gates.join(', ') +
                '.<br>Tests: ' +
                e.tests +
                '.';
            if (!reduce)
                A.animate($('#epD'), {
                    opacity: [0.3, 1],
                    duration: 400,
                    ease: 'outQuad'
                });
        }
        nodes.forEach(
            (n, i) =>
                (n.onclick = () => {
                    user = true;
                    show(i);
                })
        );
        show(0);
        if (reduce) return;
        A.animate($('#epL'), {
            left: ['-90px', '100%'],
            duration: 2600,
            loop: true,
            ease: 'inOutSine'
        });
        setInterval(() => {
            if (!user && !document.hidden) show((cur + 1) % nodes.length);
        }, 3200);
    }

    function progress() {
        const bar = document.createElement('div');
        bar.className = 'ui-progress';
        bar.setAttribute('aria-hidden', 'true');
        document.body.appendChild(bar);
        const upd = () => {
            const m = document.documentElement.scrollHeight - innerHeight;
            bar.style.transform =
                'scaleX(' + (m > 0 ? Math.min(1, scrollY / m) : 0) + ')';
        };
        addEventListener('scroll', () => requestAnimationFrame(upd), {
            passive: true
        });
        upd();
    }

    function reveal() {
        const els = $$('.ui-reveal, .sc, .ep');
        if (reduce) return;
        els.forEach((e) => (e.style.opacity = 0));
        const io = new IntersectionObserver(
            (es) =>
                es.forEach((e) => {
                    if (!e.isIntersecting) return;
                    io.unobserve(e.target);
                    A.animate(e.target, {
                        opacity: [0, 1],
                        translateY: [34, 0],
                        duration: 900,
                        ease: 'outExpo'
                    });
                }),
            { threshold: 0.12 }
        );
        els.forEach((e) => io.observe(e));
    }

    window.UI = {
        init: async function (base) {
            try {
                window.__lanePolicy = await (
                    await fetch((base || '') + 'lane-policy.json')
                ).json();
            } catch (e) {
                window.__lanePolicy = null;
            }
            beams();
            ticks();
            spotlight();
            bento();
            scaleLab();
            progress();
            reveal();
            try {
                envPath(
                    await (
                        await fetch((base || '') + 'environments.json')
                    ).json()
                );
            } catch (e) {
                $('#env-root').textContent =
                    'Could not load environments.json.';
            }
        }
    };
})();
