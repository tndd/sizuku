import {z} from 'zod';
import {createSyncServer,CHUNK_BYTES,SyncError} from './sync-server.ts';
import {ownerConfig,sameOrigin,sessionSubject,sessionCookie,matchesKey,allowRequest,readJSON,type OwnerConfig} from './sync-auth.ts';
const headers={'Cache-Control':'no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff'};
const response=(body:unknown,status=200,extra:Record<string,string>={})=>Response.json(body,{status,headers:{...headers,...extra}});
const token=z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),hash=z.string().regex(/^[a-f0-9]{64}$/),sha=z.string().regex(/^[a-f0-9]{40}$/).nullable();
const Actions=z.discriminatedUnion('action',[
 z.object({action:z.literal('devices')}).strict(),z.object({action:z.literal('snapshot'),device:token}).strict(),
 z.object({action:z.literal('chunk'),digest:hash}).strict(),
 z.object({action:z.literal('stage'),content:z.string().max(Math.ceil(CHUNK_BYTES/3)*4).regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/)}).strict(),
 z.object({action:z.literal('commit'),snapshot:z.unknown(),expectedHeadSha:sha}).strict()
]);
function server(config:OwnerConfig,fetcher:typeof fetch){return createSyncServer({owner:config.owner,repo:config.repo,appOwner:'tndd',appRepo:'sizuku',branch:config.branch,token:config.token,ownerSubject:config.owner},r=>sessionSubject(r,config),fetcher);}
export function syncHandlers(env:Record<string,string|undefined>=process.env,fetcher:typeof fetch=fetch){
 function configFor(request:Request,mutation=false){const config=ownerConfig(env);if(!config)return null;if(!sameOrigin(request,config,mutation))throw new SyncError('forbidden_origin');return config;}
 function error(e:unknown){const code=e instanceof Error?e.message:'upstream_error';const statuses:Record<string,number>={unauthorized:401,forbidden_origin:403,access_denied:403,conflict:409,result_unknown:502,transport_unknown:502,request_too_large:413,invalid_request:400,invalid_data:400,invalid_archive:400};return response({status:statuses[code]?code:'sync_failed',message:'同期できませんでした。端末内の記録は保持しています。'},statuses[code]??502);}
 const unconfigured=()=>response({status:'not_configured',configured:false,authenticated:false,message:'同期は未設定です。記録はこの端末に保存されます。'},503);
 return {
  async status(request:Request){try{const config=configFor(request);if(!config)return unconfigured();return response({configured:true,authenticated:!!await sessionSubject(request,config),repository:`${config.owner}/${config.repo}`});}catch(e){return error(e);}},
  async session(request:Request){try{const config=configFor(request,true);if(!config)return unconfigured();if(!allowRequest(request,true))return response({status:'rate_limited'},429,{'Retry-After':'60'});
   const body=z.object({key:z.string().max(256)}).strict().safeParse(await readJSON(request,1024));if(!body.success||!matchesKey(body.data.key,config))return response({status:'unauthorized',message:'接続キーを確認してください。'},401);
   return response({authenticated:true},200,{'Set-Cookie':await sessionCookie(config)});
  }catch(e){return error(e);}},
  async logout(request:Request){try{const config=configFor(request,true);if(!config)return unconfigured();return response({authenticated:false},200,{'Set-Cookie':await sessionCookie(config,true)});}catch(e){return error(e);}},
  async sync(request:Request){try{const config=configFor(request,true);if(!config)return unconfigured();if(!await sessionSubject(request,config))throw new SyncError('unauthorized');if(!allowRequest(request))return response({status:'rate_limited'},429,{'Retry-After':'60'});
   const parsed=Actions.safeParse(await readJSON(request));if(!parsed.success)throw new SyncError('invalid_request');const a=parsed.data,s=server(config,fetcher);
   switch(a.action){
    case 'devices':return response({devices:await s.listDevices(request)});
    case 'snapshot':return response(await s.describeDevice(request,a.device));
    case 'chunk':return new Response(Uint8Array.from(await s.readChunk(request,a.digest)),{headers:{...headers,'Content-Type':'application/octet-stream'}});
    case 'stage':return response(await s.stageChunk(request,Buffer.from(a.content,'base64')));
    case 'commit':return response(await s.commitStaged(request,a.snapshot,a.expectedHeadSha));
   }
  }catch(e){return error(e);}}
 };
}
