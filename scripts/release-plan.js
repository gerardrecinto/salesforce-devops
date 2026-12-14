#!/usr/bin/env node
/* Plan a release from a git diff: deploy waves, test shards and the review lane.
   node scripts/release-plan.js [--base origin/main] [--name-status FILE|-] [--shards 4] [--target 2500]
                                [--author-type human|agent] [--author NAME] [--json]
   Exit codes: 0 planned, 2 a wave would pass the platform file limit, 64 usage, 65 base ref not found. */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const Release = require('../site/release.js');

const args = process.argv.slice(2);
const opt = (n, d) => {
    const i = args.indexOf('--' + n);
    return i < 0 ? d : args[i + 1];
};
const has = (n) => args.includes('--' + n);
if (has('help')) {
    console.log(
        fs
            .readFileSync(__filename, 'utf8')
            .split('\n')
            .slice(1, 5)
            .join('\n')
            .replace(/^\/\* ?|\*\/$/g, '')
    );
    process.exit(64);
}
const root = path.join(__dirname, '..');
const policy = JSON.parse(
    fs.readFileSync(path.join(root, 'config/lane-policy.json'), 'utf8')
);

let text;
const src = opt('name-status');
if (src) text = fs.readFileSync(src === '-' ? 0 : src, 'utf8');
else {
    const base = opt('base', 'origin/main');
    try {
        execFileSync('git', ['rev-parse', '--verify', '--quiet', base], {
            stdio: 'ignore'
        });
    } catch {
        console.error(
            'base ref not found: ' + base + '. Run git fetch, or pass --base.'
        );
        process.exit(65);
    }
    text = execFileSync(
        'git',
        ['diff', '--name-status', '-M', base + '...HEAD'],
        { encoding: 'utf8' }
    );
}
const changes = Release.parseNameStatus(text);
const plan = Release.planRelease(changes, {
    shards: +opt('shards', 4),
    targetFiles: +opt('target', 2500),
    policy,
    authorType: opt('author-type', 'human'),
    author: opt('author', 'unknown')
});

if (has('json')) console.log(JSON.stringify(plan, null, 2));
else {
    const out = [];
    out.push('Files changed: ' + plan.files);
    if (plan.lane)
        out.push(
            'Lane: ' +
                plan.lane.lane +
                ' (risk ' +
                plan.lane.risk +
                '), gates: ' +
                plan.lane.gates.join(' > ')
        );
    if (plan.lane) plan.lane.reasons.forEach((r) => out.push('  - ' + r));
    out.push('Deploy waves, in order:');
    plan.waves.forEach((w, i) =>
        out.push(
            '  ' +
                (i + 1) +
                '. ' +
                w.label +
                ': ' +
                w.files +
                ' files' +
                (w.post ? ' (post-destructive)' : '') +
                ' - ' +
                w.why
        )
    );
    out.push(
        'Tests: ' +
            plan.tests.count +
            ' named, ' +
            plan.tests.shards.length +
            ' shards, estimated speedup ' +
            plan.tests.speedup.toFixed(1) +
            'x'
    );
    console.log(out.join('\n'));
    if (process.env.GITHUB_STEP_SUMMARY) {
        const md = [
            '## Release plan',
            '',
            '| Wave | Files | What |',
            '|---|---|---|'
        ].concat(
            plan.waves.map(
                (w) => '| ' + w.label + ' | ' + w.files + ' | ' + w.why + ' |'
            )
        );
        if (plan.lane)
            md.push(
                '',
                '**Lane:** ' +
                    plan.lane.lane +
                    ' (risk ' +
                    plan.lane.risk +
                    '). Gates: ' +
                    plan.lane.gates.join(', ')
            );
        fs.appendFileSync(
            process.env.GITHUB_STEP_SUMMARY,
            md.join('\n') + '\n'
        );
    }
}
process.exit(plan.limits.overPlatform ? 2 : 0);
