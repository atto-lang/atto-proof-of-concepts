// Exhaustive finite host model for ordered four-member DAGs; NOT Rust implementation execution.
function verifyPlannerClosure(){
 const n=4, all=(1<<n)-1;
 const edgePairs=[];for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)edgePairs.push([i,j]);
 let cases=0, mutantFailures=0;
 for(let g=0;g<1<<edgePairs.length;g++){
   const edges=edgePairs.filter((_,i)=>g&(1<<i));
   for(let changed=0;changed<=all;changed++)for(let units=0;units<=all;units++){
      let closed=changed;
      for(;;){const before=closed;for(const [consumer,dependency] of edges)if(closed&(1<<dependency))closed|=1<<consumer;if(before===closed)break;}
      // Independent path-based oracle, following dependencies from each unit.
      const reaches=(node)=>Boolean(changed&(1<<node))||edges.some(([c,d])=>c===node&&reaches(d));
      let expected=0;for(let i=0;i<n;i++)if((units&(1<<i))&&reaches(i))expected|=1<<i;
      if((closed&units)!==expected)throw Error("closure mismatch");
      let direct=changed;for(const [c,d] of edges)if(changed&(1<<d))direct|=1<<c;
      if((direct&units)!==expected)mutantFailures++;
      cases++;
   }
 }
 if(!mutantFailures)throw Error("nontransitive mutant survived");
 return {nodes:n,orderedDags:1<<edgePairs.length,cases,mutantFailures};
}
console.log(JSON.stringify(verifyPlannerClosure(),null,2));
