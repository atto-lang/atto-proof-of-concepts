import {parseWorkspace} from './workspace-manifest.mjs';
function verifyWorkspaceParser(parseWorkspace){
 const valid=`version = 1
[workspace]
members = ["apps/orders", "apps/payments", "packages/domain", "packages/contracts"]
[units.orders]
root = "apps/orders"
dependencies = ["packages/domain"]
[units.payments]
root = "apps/payments"
dependencies = ["packages/contracts"]
[packages.domain]
root = "packages/domain"
dependencies = ["packages/contracts"]
[packages.contracts]
root = "packages/contracts"
dependencies = []
`;
 const equal=(x,y)=>{if(JSON.stringify(x)!==JSON.stringify(y))throw Error("unexpected canonical graph");};
 const expected=[
  {id:"contracts",root:"packages/contracts",deps:[],deployable:false},
  {id:"domain",root:"packages/domain",deps:["contracts"],deployable:false},
  {id:"orders",root:"apps/orders",deps:["domain"],deployable:true},
  {id:"payments",root:"apps/payments",deps:["contracts"],deployable:true}
 ];
 equal(parseWorkspace(valid),expected);
 equal(parseWorkspace(valid.replace(/\n/g,"\r\n")),expected);
 equal(parseWorkspace(valid.replace('"apps/orders", "apps/payments"','"apps/payments", "apps/orders"')),expected);
 const parts=valid.split(/(?=^\[(?:units|packages)\.)/m);equal(parseWorkspace(parts[0]+parts.slice(1).reverse().join("")),expected);
 const negatives=[
 ["duplicate key",valid.replace("version = 1","version = 1\nversion = 1")],
 ["version",valid.replace("version = 1","version = 2")],
 ["missing version",valid.replace("version = 1\n","")],
 ["duplicate table",valid+"[units.orders]\n"],
 ["unknown key",valid.replace('root = "apps/orders"','root = "apps/orders"\nreplicas = 1')],
 ["unknown dependency",valid.replace('dependencies = ["packages/domain"]','dependencies = ["packages/missing"]')],
 ["cycle",valid.replace('dependencies = []','dependencies = ["apps/orders"]')],
 ["missing dependency metadata",valid.replace("dependencies = []","")],
 ["missing member table",valid.slice(0,valid.indexOf("[packages.contracts]"))],
 ["duplicate member root",valid.replace('root = "apps/payments"','root = "apps/orders"')],
 ["duplicate root inventory",valid.replace('"apps/orders", "apps/payments"','"apps/orders", "apps/orders"')],
 ["duplicate stable id",valid.replace("[packages.domain]","[packages.orders]")],
 ["traversal",valid.replaceAll("apps/orders","apps/../orders")],
 ["absolute path",valid.replaceAll("apps/orders","/apps/orders")],
 ["case-fold root alias",valid.replaceAll("apps/payments","apps/ORDERS")],
 ["nested roots",valid.replaceAll("apps/payments","apps/orders/nested")],
 ["duplicate dependency",valid.replace('dependencies = ["packages/domain"]','dependencies = ["packages/domain", "packages/domain"]')],
 ["trailing unknown input",valid+"# comment\n"],
 ["control character",valid+"\u0000"],
 ["no units",valid.replaceAll("[units.","[packages.")],
 ["over-budget manifest",valid+" ".repeat(65536)]
 ];
 for(const [name,source] of negatives){let rejected=false;try{parseWorkspace(source)}catch{rejected=true}if(!rejected)throw Error("accepted "+name);}
 return {positive:4,negative:negatives.length,graph:expected};
}
console.log(JSON.stringify(verifyWorkspaceParser(parseWorkspace),null,2));
