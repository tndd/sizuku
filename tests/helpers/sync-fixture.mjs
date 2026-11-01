import {createHash} from 'node:crypto';
export const sha=bytes=>createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
/** Map-like view over the fixture's live branch state, so tests can keep
 * reading and tampering with `files` as if it were the repository tree. */
class FilesFacade{
 constructor(live){this.live=live;}
 get(k){return this.live.get(k);}
 set(k,v){this.live.set(k,Buffer.from(v));return this;}
 has(k){return this.live.has(k);}
 delete(k){return this.live.delete(k);}
 keys(){return this.live.keys();}
 values(){return this.live.values();}
 entries(){return this.live.entries();}
 get size(){return this.live.size;}
 [Symbol.iterator](){return this.live[Symbol.iterator]();}
}
/** In-memory GitHub model: Contents API over a live file map, plus the Git
 * Data API (blobs/trees/commits/refs) over content-addressed objects. A ref
 * update materializes the commit's tree into the live map, mirroring how the
 * Contents API follows the branch. */
export function githubFixture(){
 const live=new Map(),blobs=new Map(),trees=new Map(),commits=new Map(),refs=new Map(),calls=[];
 let isPrivate=true,counter=0;
 const files=new FilesFacade(live);
 const hashOf=(label,data)=>createHash('sha1').update(label).update(data).digest('hex');
 const treeShaOf=entries=>hashOf('tree',JSON.stringify([...entries].sort()));
 function snapshotTree(){
  const entries=new Map();
  for(const [p,b] of live){const s=sha(b);blobs.set(s,b);entries.set(p,s);}
  const t=treeShaOf(entries);trees.set(t,entries);return t;
 }
 function makeCommit(tree,parents,message='Save private journal snapshot'){
  const c=hashOf('commit',JSON.stringify({tree,parents,message,n:counter++}));
  commits.set(c,{tree,parents,message});return c;
 }
 function materialize(commitSha){
  const tree=trees.get(commits.get(commitSha).tree);
  live.clear();
  for(const [p,s] of tree)live.set(p,blobs.get(s));
 }
 function isAncestor(anc,desc){
  const seen=new Set(),stack=[desc];
  while(stack.length){const c=stack.pop();if(c===anc)return true;if(seen.has(c))continue;seen.add(c);const cm=commits.get(c);if(cm)stack.push(...cm.parents);}
  return false;
 }
 const fetcher=async(url,init={})=>{
  calls.push({url,init});
  const seg=new URL(url).pathname.split('/').filter(Boolean);
  const rest='/'+seg.slice(3).join('/');
  if(rest==='/')return Response.json({private:isPrivate,full_name:`${seg[1]}/${seg[2]}`});
  if(rest.startsWith('/contents/')){
   const path=rest.slice('/contents/'.length);
   if(init.method==='PUT'){
    const body=JSON.parse(init.body),old=live.get(path),bytes=Buffer.from(body.content,'base64');
    if(body.sha!==(old?sha(old):undefined))return new Response('',{status:409});
    live.set(path,bytes);return Response.json({content:{sha:sha(bytes)}},{status:201});
   }
   if(path==='sync-v1/heads')return Response.json([...live.keys()].filter(p=>p.startsWith('sync-v1/heads/')).map(p=>({type:'file',name:p.split('/').at(-1)})));
   const bytes=live.get(path);
   return bytes?Response.json({type:'file',encoding:'base64',content:bytes.toString('base64'),size:bytes.length,sha:sha(bytes)}):new Response('',{status:404});
  }
  if(rest==='/git/blobs'&&init.method==='POST'){
   const body=JSON.parse(init.body),bytes=Buffer.from(body.content,'base64'),s=sha(bytes);
   blobs.set(s,bytes);return Response.json({sha:s},{status:201});
  }
  if(rest.startsWith('/git/blobs/')){
   const s=rest.slice('/git/blobs/'.length),bytes=blobs.get(s);
   return bytes?Response.json({content:bytes.toString('base64'),encoding:'base64',size:bytes.length,sha:s}):new Response('',{status:404});
  }
  if(rest.startsWith('/git/ref/heads/')){
   const c=refs.get(rest.slice('/git/ref/heads/'.length));
   return c?Response.json({ref:rest.slice('/git/'.length),object:{sha:c,type:'commit'}}):new Response('',{status:404});
  }
  if(rest==='/git/commits'&&init.method==='POST'){
   const body=JSON.parse(init.body);
   if(!trees.has(body.tree))return new Response('',{status:422});
   const c=makeCommit(body.tree,body.parents??[],body.message);
   return Response.json({sha:c,tree:{sha:body.tree}}, {status:201});
  }
  if(rest.startsWith('/git/commits/')){
   const s=rest.slice('/git/commits/'.length),c=commits.get(s);
   return c?Response.json({sha:s,tree:{sha:c.tree},parents:c.parents.map(p=>({sha:p}))}):new Response('',{status:404});
  }
  if(rest==='/git/trees'&&init.method==='POST'){
   const body=JSON.parse(init.body),entries=new Map(body.base_tree?trees.get(body.base_tree):[]);
   for(const e of body.tree){if(e.sha===null)entries.delete(e.path);else entries.set(e.path,e.sha);}
   const t=treeShaOf(entries);trees.set(t,entries);return Response.json({sha:t},{status:201});
  }
  if(rest.startsWith('/git/trees/')){
   const s=rest.slice('/git/trees/'.length),tree=trees.get(s);
   return tree?Response.json({sha:s,tree:[...tree].map(([path,blobSha])=>({path,mode:'100644',type:'blob',sha:blobSha})),truncated:false}):new Response('',{status:404});
  }
  if(rest==='/git/refs'&&init.method==='POST'){
   const body=JSON.parse(init.body),branch=body.ref.replace('refs/heads/','');
   if(refs.has(branch)||!commits.has(body.sha))return new Response('',{status:422});
   refs.set(branch,body.sha);materialize(body.sha);
   return Response.json({ref:body.ref,object:{sha:body.sha,type:'commit'}},{status:201});
  }
  if(rest.startsWith('/git/refs/heads/')&&init.method==='PATCH'){
   const branch=rest.slice('/git/refs/heads/'.length),body=JSON.parse(init.body),current=refs.get(branch);
   if(!commits.has(body.sha))return new Response('',{status:422});
   if(current&&!body.force&&!isAncestor(current,body.sha))return new Response('',{status:422});
   refs.set(branch,body.sha);materialize(body.sha);
   return Response.json({ref:`refs/heads/${branch}`,object:{sha:body.sha,type:'commit'}});
  }
  return new Response('',{status:404});
 };
 return {files,calls,fetcher,makePublic(){isPrivate=false;},commits,refs,trees,blobs,
  /** Snapshot the live files as a commit on main, simulating pre-existing
   * repository state written by an older writer. */
  seedCommit(){const c=makeCommit(snapshotTree(),[],'seed');refs.set('main',c);return c;}};
}
