import {projectOrdinalEdges} from './rust-project-projection.mjs';
function testProjection(projectOrdinalEdges){
 const members=[{id:"orders",root:"apps/orders"},{id:"domain",root:"packages/domain"},{id:"contracts",root:"packages/contracts"},{id:"payments",root:"apps/payments"}];
 const files=["packages/contracts/shared.atto","apps/orders/main.atto","packages/domain/b.atto","packages/domain/a.atto","apps/payments/main.atto"];
 const plan={entry:1,postorder:[0,3,2,1],edges:[[1,3],[3,0],[1,2],[2,0]].map(([importer,dependency])=>({importer,dependency}))};
 const want=[["domain","contracts"],["orders","domain"]];
 const eq=(a,b)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error("unexpected result")};
 const result=projectOrdinalEdges(members,files,plan);eq(result.edges,want);eq(result.complete,false);eq(result.covered_files.length,4);
 const permutations=(a)=>a.length===0?[[]]:a.flatMap((v,i)=>permutations(a.filter((_,j)=>i!==j)).map(p=>[v,...p]));
 let count=0;
 for(const p of permutations([0,1,2,3,4])){
  const index=new Map(p.map((v,i)=>[v,i]));
  const changed={entry:index.get(plan.entry),postorder:plan.postorder.map(n=>index.get(n)),edges:plan.edges.map(e=>({importer:index.get(e.importer),dependency:index.get(e.dependency)}))};
  eq(projectOrdinalEdges(members,p.map(i=>files[i]),changed),result);count++;
 }
 const neg=[
  [files,{...plan,entry:5}],[files,{...plan,postorder:[0,3,1,2]}],[files,{...plan,postorder:[0,3,3,1]}],
  [files,{...plan,edges:[...plan.edges,{importer:0,dependency:1}]}],
  [files,{...plan,edges:plan.edges.slice(0,2)}],[files,{...plan,edges:[...plan.edges,{importer:1,dependency:4}]}],
  [[...files.slice(0,4),"outside/main.atto"],plan],[[...files.slice(0,4),files[0]],plan],
  [[...files.slice(0,4),"apps/payments/../main.atto"],plan]
 ];
 for(const [f,p] of neg){let bad=false;try{projectOrdinalEdges(members,f,p)}catch{bad=true}if(!bad)throw Error("invalid plan accepted")}
 return {fixture:"ATP1 diamond ordinal shape (synthetic workspace mapping)",permutations:count,negative:neg.length,edges:want,coverage:"entrypoint only"};
}
console.log(JSON.stringify(testProjection(projectOrdinalEdges),null,2));
