// Local-only runner. GitHub CLI credentials stay in this process and are never deployed.
import {execFileSync,spawn} from 'node:child_process';
import {randomBytes,createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync,chmodSync,existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
const dir=join(homedir(),'.config','sizuku');mkdirSync(dir,{recursive:true,mode:0o700});
function secret(name){const file=join(dir,name);if(!existsSync(file))writeFileSync(file,randomBytes(32).toString('base64url'),{mode:0o600});chmodSync(file,0o600);return readFileSync(file,'utf8').trim();}
const key=secret('owner-key.txt'),sessionSecret=secret('local-session-secret.txt');
const credentialFile=join(dir,'github-token');
const token=(existsSync(credentialFile)&&readFileSync(credentialFile,'utf8').trim())?readFileSync(credentialFile,'utf8').trim():execFileSync('gh',['auth','token'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const port=process.env.SIZUKU_LOCAL_PORT??'3020';if(!/^\d{4,5}$/.test(port))throw Error('Invalid port');
const env={...process.env,SIZUKU_ORIGIN:`http://127.0.0.1:${port}`,SIZUKU_SESSION_SECRET:sessionSecret,SIZUKU_OWNER_KEY_HASH:createHash('sha256').update(key).digest('hex'),SIZUKU_GITHUB_TOKEN:token,SIZUKU_GITHUB_OWNER:'tndd',SIZUKU_DATA_REPO:'sizuku-data',SIZUKU_DATA_BRANCH:process.env.SIZUKU_DATA_BRANCH??'main'};
console.log(`ローカル同期: ${env.SIZUKU_ORIGIN}\n接続キーの保存場所: ${join(dir,'owner-key.txt')}\n保存先: tndd/sizuku-data (${env.SIZUKU_DATA_BRANCH})`);
const child=spawn(process.execPath,['node_modules/next/dist/bin/next',process.argv.includes('--production')?'start':'dev',...(process.argv.includes('--production')?[]:['--webpack']),'--hostname','127.0.0.1','--port',port],{env,stdio:'inherit'});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));child.on('exit',code=>process.exit(code??1));
