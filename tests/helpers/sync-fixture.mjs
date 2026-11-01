import {createHash} from 'node:crypto';
export const sha=bytes=>createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
export function githubFixture(){
 const files=new Map(),calls=[];let isPrivate=true;
 const fetcher=async(url,init={})=>{
  calls.push({url,init});const path=new URL(url).pathname.split('/contents/')[1];
  if(!path)return Response.json({private:isPrivate,full_name:'tndd/sizuku_storage'});
  if(init.method==='PUT'){const body=JSON.parse(init.body),old=files.get(path),bytes=Buffer.from(body.content,'base64');if(body.sha!==(old?sha(old):undefined))return new Response('',{status:409});files.set(path,bytes);return Response.json({content:{sha:sha(bytes)}},{status:201});}
  if(path==='sync-v1/heads')return Response.json([...files.keys()].filter(p=>p.startsWith('sync-v1/heads/')).map(p=>({type:'file',name:p.split('/').at(-1)})));
  const bytes=files.get(path);return bytes?Response.json({type:'file',encoding:'base64',content:bytes.toString('base64'),size:bytes.length,sha:sha(bytes)}):new Response('',{status:404});
 };
 return {files,calls,fetcher,makePublic(){isPrivate=false;}};
}
