// Host projection of Rust ProjectGraphPlan ordinals into workspace member edges.
// Synthetic adapter, no compiler invocation; never complete or authorizing.
export function projectOrdinalEdges(members, files, plan) {
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  check(Array.isArray(members)&&members.length>0&&members.length<=256,"invalid members");
  const ids=new Set(),roots=new Set();
  for(const m of members){
    check(m&&typeof m.id==="string"&&/^[a-z][a-z0-9_-]{0,63}$/.test(m.id)&&!ids.has(m.id),"invalid member identity");
    check(typeof m.root==="string"&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]*(\/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*$/.test(m.root)&&!roots.has(m.root.toLowerCase()),"invalid root");
    ids.add(m.id);roots.add(m.root.toLowerCase());
  }
  for(const a of roots)for(const b of roots)check(a===b||!a.startsWith(b+"/"),"overlap");
  check(Array.isArray(files)&&files.length>0&&files.length<=4096,"invalid file inventory");
  const seenPaths=new Set();
  const owners=files.map(p=>{
    check(typeof p==="string"&&p.length<=1024&&/^[A-Za-z0-9_-][A-Za-z0-9_.-]*(\/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*\.atto$/.test(p)&&!seenPaths.has(p.toLowerCase()),"invalid or duplicate source path");
    seenPaths.add(p.toLowerCase());
    const owner=members.find(m=>p.startsWith(m.root+"/"));
    check(owner,"source outside declared member");
    return owner.id;
  });
  const ordinal=n=>Number.isInteger(n)&&n>=0&&n<files.length;
  check(plan&&ordinal(plan.entry)&&Array.isArray(plan.postorder)&&Array.isArray(plan.edges),"invalid project plan");
  check(plan.postorder.length>0&&plan.postorder.length<=files.length&&plan.postorder.every(ordinal)&&new Set(plan.postorder).size===plan.postorder.length&&plan.postorder.at(-1)===plan.entry,"invalid postorder");
  const order=new Map(plan.postorder.map((n,i)=>[n,i]));
  const next=new Map(), edges=new Set();
  check(plan.edges.length<=65536,"edge budget exceeded");
  for(const e of plan.edges){
    check(e&&ordinal(e.importer)&&ordinal(e.dependency)&&order.has(e.importer)&&order.has(e.dependency)&&order.get(e.dependency)<order.get(e.importer),"invalid dependency order");
    if(!next.has(e.importer))next.set(e.importer,new Set());
    next.get(e.importer).add(e.dependency);
    const a=owners[e.importer],b=owners[e.dependency];if(a!==b)edges.add(a+" "+b);
  }
  const reached=new Set([plan.entry]),todo=[plan.entry];
  while(todo.length)for(const d of next.get(todo.pop())??[])if(!reached.has(d)){reached.add(d);todo.push(d)}
  check(reached.size===order.size,"disconnected postorder");
  return {entry:files[plan.entry],covered_files:[...reached].map(n=>files[n]).sort(),edges:[...edges].sort().map(s=>s.split(" ")),complete:false,evidence:"ENTRYPOINT_PLAN_ONLY",selective_build_authorized:false};
}
