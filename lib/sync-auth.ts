import {createHash,timingSafeEqual} from 'node:crypto';
import {sealData,unsealData} from 'iron-session';
export const SESSION_TTL=60*60*24*30;
const COOKIE='sizuku-owner';
export type OwnerConfig={origin:string;secret:string;keyHash:string;owner:string;repo:string;token:string;branch:string};
export function ownerConfig(env:Record<string,string|undefined>=process.env):OwnerConfig|null{
 const origin=env.SIZUKU_ORIGIN,secret=env.SIZUKU_SESSION_SECRET,keyHash=env.SIZUKU_OWNER_KEY_HASH,token=env.SIZUKU_GITHUB_TOKEN;
 if(!origin||!secret||secret.length<32||!keyHash||!/^[a-f0-9]{64}$/.test(keyHash)||!token)return null;
 try{const url=new URL(origin);if(url.origin!==origin||url.username||url.password||!(url.protocol==='https:'||(url.protocol==='http:'&&['localhost','127.0.0.1'].includes(url.hostname))))return null;}catch{return null;}
 return {origin,secret,keyHash,token,owner:env.SIZUKU_GITHUB_OWNER??'tndd',repo:env.SIZUKU_DATA_REPO??'sizuku-data',branch:env.SIZUKU_DATA_BRANCH??'main'};
}
export function sameOrigin(request:Request,config:OwnerConfig,mutation=false){
 // Next's Node adapter may normalize request.url to localhost behind a trusted host.
 const origin=request.headers.get('origin'),host=request.headers.get('host')??new URL(request.url).host;return host===new URL(config.origin).host&&(!mutation||origin===config.origin)&&(!origin||origin===config.origin)&&!['cross-site','same-site'].includes(request.headers.get('sec-fetch-site')??'');
}
export function matchesKey(key:unknown,config:OwnerConfig){return typeof key==='string'&&key.length<=256&&timingSafeEqual(createHash('sha256').update(key).digest(),Buffer.from(config.keyHash,'hex'));}
export async function sessionSubject(request:Request,config:OwnerConfig){
 try{const raw=request.headers.get('cookie')?.split(';').map(v=>v.trim()).find(v=>v.startsWith(COOKIE+'='))?.slice(COOKIE.length+1);if(!raw)return null;
  const session=await unsealData<{subject?:string;access?:string}>(raw,{password:config.secret,ttl:SESSION_TTL});
  return session.subject===config.owner&&session.access===config.keyHash?{subject:config.owner}:null;
 }catch{return null;}
}
export async function sessionCookie(config:OwnerConfig,logout=false){
 const value=logout?'':await sealData({subject:config.owner,access:config.keyHash},{password:config.secret,ttl:SESSION_TTL});
 return `${COOKIE}=${value}; Path=/api/sync; HttpOnly; SameSite=Strict; Max-Age=${logout?0:SESSION_TTL}${config.origin.startsWith('https:')?'; Secure':''}`;
}
// Supplemental per-instance abuse control. Authentication uses a generated 256-bit key.
const buckets=new Map<string,{start:number;count:number}>();
export function allowRequest(request:Request,login=false,now=Date.now()){
 const key=createHash('sha256').update(`${login?'login':'sync'}:${request.headers.get('x-forwarded-for')??'local'}`).digest('hex');
 let entry=buckets.get(key);if(!entry||now-entry.start>=60000){entry={start:now,count:0};buckets.set(key,entry);}
 if(buckets.size>1024){for(const [k,v] of buckets)if(now-v.start>=60000)buckets.delete(k);if(buckets.size>1024)buckets.delete(buckets.keys().next().value!);}
 return ++entry.count<=(login?10:180);
}
export async function readJSON(request:Request,max=800*1024){
 if(!request.headers.get('content-type')?.startsWith('application/json'))throw Error('invalid_request');
 if(Number(request.headers.get('content-length'))>max)throw Error('request_too_large');
 if(!request.body)throw Error('invalid_request');const reader=request.body.getReader(),parts:Uint8Array[]=[];let size=0;
 for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw Error('request_too_large');}parts.push(value);}
 try{return JSON.parse(Buffer.concat(parts).toString('utf8')) as unknown;}catch{throw Error('invalid_request');}
}
