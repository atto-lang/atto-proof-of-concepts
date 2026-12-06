// Host-only read-only adapter. No checkout, fetch, build or deployment.
import { spawnSync } from 'node:child_process';
import { TextDecoder } from 'node:util';
const MAX = 8 * 1024 * 1024;
const oid = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const decode = bytes => new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
export function gitChanges(root, base, head) {
  if (!oid.test(base) || !oid.test(head)) throw Error('full lowercase object IDs required');
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  const git = (...args) => {
    const r = spawnSync('git', ['--no-replace-objects', '-C', root, ...args], {
      env, maxBuffer: MAX, timeout: 15000, windowsHide: true
    });
    if (r.error || r.status !== 0) throw Error('Git snapshot operation failed');
    return r.stdout;
  };
  const resolve = id => {
    if (decode(git('cat-file', '-t', id)).trim() !== 'commit') throw Error('not a commit');
    const actual = decode(git('rev-parse', '--verify', id + '^{commit}')).trim();
    if (actual !== id) throw Error('commit identity mismatch');
    const tree = decode(git('rev-parse', '--verify', id + '^{tree}')).trim();
    if (!oid.test(tree)) throw Error('invalid tree identity');
    return tree;
  };
  const baseTree = resolve(base), headTree = resolve(head);
  // Disable rename detection: a rename becomes deletion + addition, retaining both paths.
  const raw = decode(git('diff-tree', '--no-commit-id', '-r', '--name-only', '-z', '--no-renames', '--no-ext-diff', '--no-textconv', '--no-relative', '--ignore-submodules=none', baseTree, headTree, '--'));
  if (raw && !raw.endsWith('\0')) throw Error('incomplete path list');
  const changed = raw ? raw.slice(0, -1).split('\0') : [];
  for (const path of changed) {
    if (!path || /[\\:\x00-\x1f\x7f-\x9f]/u.test(path) || path.split('/').some(x => !x || x === '.' || x === '..')) throw Error('unsupported changed path');
  }
  if (new Set(changed).size !== changed.length) throw Error('duplicate path');
  changed.sort((a,b) => Buffer.compare(Buffer.from(a),Buffer.from(b)));
  return {base, head, baseTree, headTree, changed};
}
