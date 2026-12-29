// Host-only structural comparison. Report metadata matching is not authentication.
// Never grants selective build or deployment authorization.
export function compareDeclaredImports(members, report, expected) {
  const must=(ok,msg)=>{if(!ok)throw Error(msg)};
  const isOid=x=>typeof x==="string"&&/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(x);
  const keys=(o,names)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).sort().join(",")===[...names].sort().join(",");
  const fields=["source_commit","source_tree","compiler_commit","compiler_tree","backend","target_profile"];
  must(keys(expected,fields),"invalid expected context");
  for(const f of fields.slice(0,4))must(isOid(expected[f]),"invalid expected object identity");
  must(["java","llvm","wasm","forge","net","cranelift","rs","js","hdl","realtime"].includes(expected.backend),"unknown backend");
  must(typeof expected.target_profile==="string"&&/^[a-zA-Z0-9_.-]{1,128}$/.test(expected.target_profile),"invalid profile");
  must(keys(report,[...fields,"members","edges","complete"]),"invalid report shape");
  for(const f of fields)must(report[f]===expected[f],"report context mismatch");
  must(report.complete===true,"incomplete compiler report");
  must(Array.isArray(members)&&members.length>0&&members.length<=256,"invalid member inventory");
  const ids=new Set();
  for(const m of members){must(m&&typeof m.id==="string"&&/^[a-z][a-z0-9_-]{0,63}$/.test(m.id)&&!ids.has(m.id)&&Array.isArray(m.deps),"invalid declared member");ids.add(m.id)}
  must(Array.isArray(report.members)&&report.members.length===ids.size&&new Set(report.members).size===ids.size&&report.members.every(id=>ids.has(id)),"incomplete or duplicate member coverage");
  const declared=new Set(), actual=new Set();
  const key=(a,b)=>{must(ids.has(a)&&ids.has(b)&&a!==b,"invalid inter-member dependency");return a+" "+b};
  for(const m of members)for(const d of m.deps){const k=key(m.id,d);must(!declared.has(k),"duplicate declared edge");declared.add(k)}
  must(Array.isArray(report.edges)&&report.edges.length<=65536,"invalid report edges");
  for(const e of report.edges){must(Array.isArray(e)&&e.length===2,"invalid edge");const k=key(...e);must(!actual.has(k),"duplicate reported edge");actual.add(k)}
  const missing=[...actual].filter(k=>!declared.has(k)).sort().map(k=>k.split(" "));
  const extra=[...declared].filter(k=>!actual.has(k)).sort().map(k=>k.split(" "));
  return {missing_declared_edges:missing,extra_declared_edges:extra,coverage:missing.length?"MISSING_EDGES":"STRUCTURAL_SUPERSET",authentication:"NOT_VERIFIED",selective_build_authorized:false,deployment_authorized:false};
}
