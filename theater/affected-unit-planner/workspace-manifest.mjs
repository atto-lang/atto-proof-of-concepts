// Experimental strict workspace TOML subset. Not a full TOML parser or package resolver.
// The result matches the existing Rust Member shape. Does not authorize builds/deployment.
export function parseWorkspace(text) {
  const require = (ok, msg) => { if (!ok) throw Error(msg); };
  const idPattern = /^[a-z][a-z0-9_-]{0,63}$/;
  const pathPattern = /^[A-Za-z0-9_-][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9_-][A-Za-z0-9_.-]*)*$/;
  const validPath = p => typeof p === "string" && p.length <= 256 && pathPattern.test(p) && p.split("/").every(s=>!s.endsWith("."));
  const array = raw => {
    // Deliberately restricted TOML subset: JSON-compatible, single-line arrays
    // of unescaped strings; comments, interpolation, and other TOML forms rejected.
    require(/^\[\s*(?:"[A-Za-z0-9_./-]+"\s*(?:,\s*"[A-Za-z0-9_./-]+"\s*)*)?\]$/.test(raw),"invalid path array");
    const a=JSON.parse(raw);
    require(a.length<=256 && a.every(validPath) && new Set(a).size===a.length,"invalid or duplicate path");
    return a;
  };
  require(typeof text==="string"&&text.length<=65536&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(text),"invalid manifest bytes");
  const tables=new Map([["",new Map()]]);
  let current="";
  for(const line of text.split(/\r?\n/)){
    const s=line.trim();
    if(!s)continue;
    const table=/^\[(workspace|(?:units|packages)\.([a-z][a-z0-9_-]{0,63}))\]$/.exec(s);
    if(table){
      current=table[1];
      require(!tables.has(current)&&tables.size<259,"duplicate or excessive table");
      tables.set(current,new Map());continue;
    }
    const assignment=/^([a-z_]+)\s*=\s*(.+)$/.exec(s);
    require(assignment,"unsupported manifest syntax");
    const [,k,v]=assignment, map=tables.get(current);
    require(!map.has(k),"duplicate key");
    const allowed=current===""?["version"]:current==="workspace"?["members"]:["root","dependencies"];
    require(allowed.includes(k),"unknown field");
    if(k==="version"){require(v==="1","unsupported version");map.set(k,1);}
    else if(k==="root"){
      require(/^"[A-Za-z0-9_./-]+"$/.test(v),"invalid root");
      const p=JSON.parse(v);require(validPath(p),"invalid root path");map.set(k,p);
    }else map.set(k,array(v));
  }
  require(tables.get("").get("version")===1,"missing version");
  const roots=tables.get("workspace")?.get("members");
  require(Array.isArray(roots)&&roots.length>0,"missing workspace members");
  const rows=[], ids=new Set(), byRoot=new Map(), folded=new Set();
  for(const [name,map] of tables){
    if(name===""||name==="workspace")continue;
    const [kind,id]=name.split(".");
    const root=map.get("root"),deps=map.get("dependencies");
    require(idPattern.test(id)&&!ids.has(id)&&validPath(root)&&Array.isArray(deps),"invalid or incomplete member");
    require(roots.includes(root)&&!byRoot.has(root)&&!folded.has(root.toLowerCase()),"undeclared or ambiguous root");
    ids.add(id);folded.add(root.toLowerCase());byRoot.set(root,id);
    rows.push({id,root,deps,deployable:kind==="units"});
  }
  require(rows.length===roots.length,"missing explicit dependency metadata");
  for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
    const a=rows[i].root.toLowerCase(),b=rows[j].root.toLowerCase();
    require(!(a.startsWith(b+"/")||b.startsWith(a+"/")),"overlapping roots");
  }
  for(const row of rows){
    require(row.deps.every(d=>byRoot.has(d)),"unknown dependency");
    row.deps=row.deps.map(d=>byRoot.get(d)).sort();
  }
  const resolved=new Set();
  while(resolved.size<rows.length){
    const previous=resolved.size;
    for(const row of rows)if(row.deps.every(d=>resolved.has(d)))resolved.add(row.id);
    require(resolved.size>previous,"dependency cycle");
  }
  require(rows.some(r=>r.deployable),"no deployment units");
  return rows.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
}
