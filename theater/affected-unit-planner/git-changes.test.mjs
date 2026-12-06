import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { gitChanges } from './git-changes.mjs';

test('immutable Git snapshots: edits, deletion, rename, mode change, dirty worktree and rejection', () => {
  const root = mkdtempSync(join(tmpdir(), 'theater-git-'));
  try {
    const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
    git('init', '-q'); git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.invalid');
    for (const d of ['apps/orders', 'apps/payments', 'packages/contracts']) mkdirSync(join(root,d),{recursive:true});
    for (const p of ['apps/orders/a.atto','apps/orders/remove.atto','apps/orders/move.atto','packages/contracts/api.atto','apps/payments/mode.atto']) writeFileSync(join(root,p),'one\n');
    git('add','.'); git('commit','-qm','base'); const base=git('rev-parse','HEAD');
    writeFileSync(join(root,'apps/orders/a.atto'),'two\n');
    rmSync(join(root,'apps/orders/remove.atto'));
    renameSync(join(root,'apps/orders/move.atto'),join(root,'apps/payments/move.atto'));
    git('add','-A'); git('update-index','--chmod=+x','apps/payments/mode.atto'); git('commit','-qm','head'); const head=git('rev-parse','HEAD');
    writeFileSync(join(root,'packages/contracts/api.atto'),'uncommitted\n');
    const expected=['apps/orders/a.atto','apps/orders/move.atto','apps/orders/remove.atto','apps/payments/mode.atto','apps/payments/move.atto'];
    const plan=gitChanges(root,base,head);
    assert.deepEqual(plan.changed,expected);
    assert.equal(plan.baseTree,git('rev-parse',base+'^{tree}'));
    assert.equal(plan.headTree,git('rev-parse',head+'^{tree}'));
    assert.deepEqual(gitChanges(root,head,base).changed,expected);
    assert.deepEqual(gitChanges(root,head,head).changed,[]);
    assert.throws(()=>gitChanges(root,'HEAD',head));
    assert.throws(()=>gitChanges(root,plan.baseTree,head));
    assert.throws(()=>gitChanges(root,'0'.repeat(40),head));
    writeFileSync(join(root,'apps/orders/bad\nname.atto'),'bad'); git('add','-A'); git('commit','-qm','bad path');
    assert.throws(()=>gitChanges(root,head,git('rev-parse','HEAD')),/unsupported changed path/);
  } finally { rmSync(root,{recursive:true,force:true}); }
});
