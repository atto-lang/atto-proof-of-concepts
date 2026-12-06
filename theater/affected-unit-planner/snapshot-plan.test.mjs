import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,mkdirSync,writeFileSync,rmSync,symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join,dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { snapshotPlan } from './snapshot-plan.mjs';
test('immutable manifest-to-plan pipeline and conservative admission',()=>{
  const root=mkdtempSync(join(tmpdir(),'theater-plan-'));
  try {
    const git=(...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
    const write=(p,s)=>{mkdirSync(dirname(join(root,p)),{recursive:true});writeFileSync(join(root,p),s);};
    const commit=()=>{git('add','-A');git('commit','--allow-empty','-qm','fixture');return git('rev-parse','HEAD');};
    const manifest=(payments=true)=>'version = 1\n[workspace]\nmembers = ["apps/orders",'+(payments?' "apps/payments",':'')+' "packages/contracts"]\n[units.orders]\nroot = "apps/orders"\ndependencies = ["packages/contracts"]\n'+(payments?'[units.payments]\nroot = "apps/payments"\ndependencies = ["packages/contracts"]\n':'')+'[packages.contracts]\nroot = "packages/contracts"\ndependencies = []\n';
    git('init','-q');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');
    write('atto.workspace.toml',manifest());
    for(const p of ['apps/orders','apps/payments','packages/contracts']){write(p+'/.atto.pkg.toml','version = 1\n');write(p+'/main.atto','original\n');}
    const base=commit();
    write('apps/orders/main.atto','changed\n');const leaf=commit();
    let p=snapshotPlan(root,base,leaf);
    assert.deepEqual(p.candidate_rebuild,['orders']);assert.deepEqual(p.rebuild,['orders','payments']);assert.equal(p.deployment_authorized,false);
    write('packages/contracts/main.atto','changed\n');const shared=commit();
    p=snapshotPlan(root,leaf,shared);assert.deepEqual(p.candidate_rebuild,['orders','payments']);
    write('atto.workspace.toml','invalid dirty file');assert.deepEqual(snapshotPlan(root,shared,shared).rebuild,[]);
    write('atto.workspace.toml',manifest(false));rmSync(join(root,'apps/payments'),{recursive:true});const removed=commit();
    p=snapshotPlan(root,shared,removed);assert.deepEqual(p.retirement_candidates,['payments']);assert.deepEqual(p.rebuild,['orders']);assert.equal(p.deployment_authorized,false);
    write('apps/orders/.ores.pkg.toml','legacy');const ambiguous=commit();assert.throws(()=>snapshotPlan(root,removed,ambiguous),/exactly one package manifest/);
    rmSync(join(root,'apps/orders/.ores.pkg.toml'));symlinkSync('main.atto',join(root,'apps/orders/link'));const link=commit();assert.throws(()=>snapshotPlan(root,removed,link),/unsupported tree object/);
    rmSync(join(root,'apps/orders/link'));rmSync(join(root,'apps/orders/.atto.pkg.toml'));const missing=commit();assert.throws(()=>snapshotPlan(root,removed,missing),/exactly one package manifest/);
    write('apps/orders/.atto.pkg.toml','version = 1');write('atto.workspace.toml',manifest(false).replace('dependencies = []','dependencies = ["apps/orders"]'));const cycle=commit();assert.throws(()=>snapshotPlan(root,removed,cycle),/dependency cycle/);
  } finally {rmSync(root,{recursive:true,force:true});}
});
