// Host-only preview. A declared graph is not compiler-verified dependency evidence.
import { spawnSync } from 'node:child_process';
import { TextDecoder } from 'node:util';
import { gitChanges } from './git-changes.mjs';
import { parseWorkspace } from './workspace-manifest.mjs';
const decode = b => new TextDecoder('utf-8', {fatal:true,ignoreBOM:true}).decode(b);
export function snapshotPlan(root, base, head) {
  const diff = gitChanges(root, base, head);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k])=>!k.startsWith('GIT_')));
  const git = (...args) => {
    const r = spawnSync('git',['--no-replace-objects','-C',root,...args],{env,timeout:15000,maxBuffer:8*1024*1024});
    if(r.error || r.status !== 0) throw Error('Git snapshot read failed');
    return decode(r.stdout);
  };
  function graph(tree) {
    const inventory = git('ls-tree','-r','-z',tree);
    if(inventory && !inventory.endsWith('\0')) throw Error('incomplete tree inventory');
    const files = new Set(), folded = new Set();
    for(const row of inventory ? inventory.slice(0,-1).split('\0') : []) {
      const m = /^(100644|100755) blob ([0-9a-f]{40}|[0-9a-f]{64})\t(.+)$/u.exec(row);
      if(!m) throw Error('unsupported tree object');
      const p=m[3];
      if(/[\\:\x00-\x1f\x7f-\x9f]/u.test(p)||p.split('/').some(x=>!x||x==='.'||x==='..'||x.toLowerCase()==='.git')) throw Error('unsupported tree path');
      if(folded.has(p.toLowerCase())) throw Error('case-ambiguous tree path');
      files.add(p); folded.add(p.toLowerCase());
    }
    if(!files.has('atto.workspace.toml')) throw Error('missing workspace manifest');
    const members=parseWorkspace(git('cat-file','blob',tree+':atto.workspace.toml'));
    for(const m of members) {
      const candidates=['.atto.pkg.toml','.ores.pkg.toml'].filter(p=>files.has(m.root+'/'+p));
      if(candidates.length!==1) throw Error('member requires exactly one package manifest');
    }
    return members;
  }
  const old=graph(diff.baseTree), next=graph(diff.headTree);
  const all=next.filter(m=>m.deployable).map(m=>m.id);
  const retirement_candidates=old.filter(m=>m.deployable&&!next.some(n=>n.id===m.id&&n.deployable)).map(m=>m.id);
  let candidate_rebuild=[];
  if(JSON.stringify(old)!==JSON.stringify(next)) candidate_rebuild=all;
  else {
    const selected=new Set();
    for(const p of diff.changed) {
      const m=next.find(n=>p===n.root||p.startsWith(n.root+'/'));
      if(!m||['.atto.pkg.toml','.ores.pkg.toml','atto.lock','atto.workspace.toml'].includes(p.split('/').at(-1))) next.forEach(n=>selected.add(n.id));
      else selected.add(m.id);
    }
    for(;;) {
      const n=selected.size;
      for(const m of next) if(m.deps.some(d=>selected.has(d))) selected.add(m.id);
      if(n===selected.size) break;
    }
    candidate_rebuild=all.filter(id=>selected.has(id));
  }
  return {...diff, candidate_rebuild, rebuild:diff.changed.length?all:[], retirement_candidates, graph_evidence:'DECLARED_ONLY', deployment_authorized:false};
}
