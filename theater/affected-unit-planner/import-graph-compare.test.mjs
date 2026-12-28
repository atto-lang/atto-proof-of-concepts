import {compareDeclaredImports} from './import-graph-compare.mjs';
function checkImportComparison(compareDeclaredImports){
  const e={source_commit:"a".repeat(40),source_tree:"b".repeat(40),compiler_commit:"c".repeat(40),compiler_tree:"d".repeat(40),backend:"llvm",target_profile:"native"};
  const members=[{id:"orders",deps:["domain","contracts"]},{id:"domain",deps:["contracts"]},{id:"contracts",deps:[]}];
  const r={...e,members:["orders","domain","contracts"],edges:[["orders","domain"],["domain","contracts"]],complete:true};
  const good=compareDeclaredImports(members,r,e);
  if(good.coverage!=="STRUCTURAL_SUPERSET"||good.extra_declared_edges.length!==1||good.selective_build_authorized)throw Error("positive control");
  const omitted=compareDeclaredImports([{id:"orders",deps:[]},...members.slice(1)],r,e);
  if(JSON.stringify(omitted.missing_declared_edges)!==JSON.stringify([["orders","domain"]])||omitted.selective_build_authorized)throw Error("missing edge control");
  const mutations=[
    x=>x.source_tree="e".repeat(40),x=>x.compiler_commit="e".repeat(40),x=>x.target_profile="other",x=>x.backend="rs",
    x=>x.complete=false,x=>x.members.pop(),x=>x.members[1]=x.members[0],x=>x.edges.push(["orders","unknown"]),
    x=>x.edges.push(["orders","orders"]),x=>x.edges.push(x.edges[0]),x=>x.edges.push(["orders"]),x=>x.authenticated=true
  ];
  for(const mutate of mutations){const copy=JSON.parse(JSON.stringify(r));mutate(copy);let bad=false;try{compareDeclaredImports(members,copy,e)}catch{bad=true}if(!bad)throw Error("mutation accepted")}
  // Exhaustive graph inclusion property: any declared superset of real edges
  // must include all actual reverse-reachable deployment units for a change.
  const pairs=[];for(let i=0;i<4;i++)for(let j=i+1;j<4;j++)pairs.push([i,j]);
  const closure=(g,changes)=>{let c=changes;for(;;){const old=c;for(let k=0;k<pairs.length;k++){const [u,v]=pairs[k];if((g&(1<<k))&&(c&(1<<v)))c|=1<<u}if(c===old)return c}};
  const reachable=(g,changed,u)=>!!(changed&(1<<u))||pairs.some(([a,b],k)=>a===u&&(g&(1<<k))&&reachable(g,changed,b));
  let cases=0,unsafe=0;
  for(let actual=0;actual<64;actual++)for(let declared=0;declared<64;declared++)for(let changed=0;changed<16;changed++){
    const expected=Array.from({length:4},(_,i)=>reachable(actual,changed,i)?1<<i:0).reduce((a,b)=>a|b,0);
    const selected=closure(declared,changed);
    if((actual&~declared)===0){if(expected&~selected)throw Error("superset theorem counterexample");cases++}
    else if(expected&~selected)unsafe++;
  }
  if(!unsafe)throw Error("missing edge mutant not detected");
  return {positive:2,negative:mutations.length,superset_cases:cases,unsafe_non_superset_cases:unsafe};
}
console.log(JSON.stringify(checkImportComparison(compareDeclaredImports),null,2));
