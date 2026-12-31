// Random workspaces in a real Git repository, planned three ways: snapshot-plan.mjs, planner.rs
// (compiled here with rustc), and a plain walk of the dependency graph. All three must agree.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { snapshotPlan } from './snapshot-plan.mjs';

const CASES = 25;
const planner = fileURLToPath(new URL('./planner.rs', import.meta.url));

/** Reads one case per line as tab-separated fields and prints the units planner.rs selects. */
const DRIVER = `
#[path = ${JSON.stringify(planner)}]
#[allow(dead_code)]
mod planner;
use std::io::BufRead;
fn members(text: &str) -> Vec<planner::Member> {
    text.split(';').map(|row| {
        let f: Vec<&str> = row.split('|').collect();
        planner::Member { id: f[0].into(), root: f[1].into(), deployable: f[2] == "unit",
            deps: f[3].split(',').filter(|d| !d.is_empty()).map(Into::into).collect() }
    }).collect()
}
fn main() {
    for line in std::io::stdin().lock().lines() {
        let line = line.unwrap();
        let f: Vec<&str> = line.split('\\t').collect();
        let changed: Vec<String> = f[2].split(',').filter(|p| !p.is_empty()).map(Into::into).collect();
        let plan = planner::plan_between(&members(f[0]), &members(f[1]), &changed).unwrap();
        println!("{}\\t{}", plan.rebuild.join(","), plan.retirement_candidates.join(","));
    }
}`;

function generator(seed) {
  let state = seed >>> 0;
  const next = size => { state = Math.imul(state ^ (state >>> 15), 0x2c1b3c6d) + 0x9e3779b9 >>> 0; return (state >>> 8) % size; };
  return { next, chance: percent => next(100) < percent };
}

const manifest = members => ['version = 1', '[workspace]', 'members = [' + members.map(m => JSON.stringify(m.root)).join(', ') + ']',
  ...members.flatMap(m => [`[${m.unit ? 'units' : 'packages'}.${m.id}]`, `root = ${JSON.stringify(m.root)}`,
    `dependencies = [${m.deps.map(id => JSON.stringify(members.find(o => o.id === id).root)).join(', ')}]`])].join('\n') + '\n';

/** A unit must be rebuilt when it, or anything it needs directly or not, changed. */
function expected(members, changedMembers) {
  const needs = id => [id, ...members.find(m => m.id === id).deps.flatMap(needs)];
  return members.filter(m => m.unit && needs(m.id).some(id => changedMembers.has(id))).map(m => m.id).sort();
}

test('three planners agree on random workspaces and changes', t => {
  const root = mkdtempSync(join(tmpdir(), 'theater-differential-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repository = join(root, 'repository');
  mkdirSync(repository);
  const git = (...args) => execFileSync('git', ['-C', repository, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgSign=false', ...args], { encoding: 'utf8' }).trim();
  const write = (path, text) => { mkdirSync(dirname(join(repository, path)), { recursive: true }); writeFileSync(join(repository, path), text); };
  const commit = () => { git('add', '--all'); git('commit', '--allow-empty', '--quiet', '-m', 'fixture'); return git('rev-parse', 'HEAD'); };
  git('init', '--quiet');

  const cases = [], seen = { some: 0, none: 0, everything: 0, graph: 0, retired: 0 };
  for (let seed = 1; seed <= CASES; seed++) {
    const { next, chance } = generator(seed);
    git('rm', '-r', '--quiet', '--ignore-unmatch', '.');
    // Similar names on purpose: app, app-1 and app1 must not be mistaken for each other.
    const members = Array.from({ length: 2 + next(6) }, (_, i) => ({ id: 'm' + i, root: ['apps/app', 'apps/app-1', 'apps/app1', 'packages/a.b', 'packages/a', 'x', 'packages/deep/er'][i], unit: i === 0 || chance(50), deps: [] }));
    members.forEach((m, i) => { m.deps = members.slice(i + 1).filter(() => chance(35)).map(o => o.id); });
    write('atto.workspace.toml', manifest(members));
    write('README.md', 'original\n');
    for (const m of members) for (const file of ['.atto.pkg.toml', 'main.atto', 'src/été 1.atto']) write(m.root + '/' + file, 'original\n');
    const base = commit();

    const after = structuredClone(members), changed = new Set();
    const everything = () => after.forEach(m => changed.add(m.id));
    let graph = false;
    for (let edits = next(4); edits > 0; edits--) {
      const m = after[next(after.length)];
      switch (next(8)) {
        case 0: write('README.md', 'changed ' + seed + '\n'); everything(); break;
        case 1: write(m.root + '/.atto.pkg.toml', 'changed ' + seed + '\n'); everything(); break;
        case 2: rmSync(join(repository, m.root, 'src'), { recursive: true, force: true }); changed.add(m.id); break;
        case 3: if (m.id !== 'm0') { m.unit = !m.unit; graph = true; } break;
        default: write(m.root + (chance(50) ? '/main.atto' : '/new/file.atto'), 'changed ' + seed + '\n'); changed.add(m.id);
      }
    }
    graph = graph && JSON.stringify(after) !== JSON.stringify(members);
    if (graph) { write('atto.workspace.toml', manifest(after)); everything(); }
    const head = commit();

    const units = after.filter(m => m.unit).map(m => m.id).sort();
    const want = expected(after, changed);
    const retired = members.filter(m => m.unit && !after.find(o => o.id === m.id).unit).map(m => m.id).sort();
    const plan = snapshotPlan(repository, base, head);
    assert.deepEqual(plan.candidate_rebuild, want, 'seed ' + seed);
    assert.deepEqual(plan.retirement_candidates, retired, 'seed ' + seed);
    assert.deepEqual(plan.rebuild, plan.changed.length ? units : [], 'seed ' + seed);
    assert.equal(plan.deployment_authorized, false);
    const rows = list => list.map(m => [m.id, m.root, m.unit ? 'unit' : 'package', m.deps.join()].join('|')).join(';');
    cases.push({ seed, line: [rows(members), rows(after), plan.changed.join()].join('\t'), want: want.join() + '\t' + retired.join() });
    seen[graph ? 'graph' : want.length === 0 ? 'none' : want.length === units.length ? 'everything' : 'some']++;
    if (retired.length) seen.retired++;
  }
  for (const [kind, count] of Object.entries(seen)) assert.ok(count > 0, 'no random case was of the kind: ' + kind);

  writeFileSync(join(root, 'driver.rs'), DRIVER);
  const binary = join(root, 'driver');
  const built = spawnSync('rustc', ['--edition=2021', join(root, 'driver.rs'), '-o', binary], { encoding: 'utf8' });
  assert.equal(built.status, 0, built.stderr);
  const answers = execFileSync(binary, { input: cases.map(c => c.line).join('\n') + '\n', encoding: 'utf8' }).split('\n');
  cases.forEach((c, i) => assert.equal(answers[i], c.want, 'planner.rs, seed ' + c.seed));
});
