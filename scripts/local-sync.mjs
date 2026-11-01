// Credentials stay in the loopback-only process and are never deployed.
import {execFileSync, spawn} from 'node:child_process';
import {readFileSync, existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
const file = join(homedir(), '.config', 'sizuku', 'github-token');
const token = (existsSync(file) && readFileSync(file, 'utf8').trim()) || execFileSync('gh', ['auth', 'token'], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim();
const port = process.env.SIZUKU_LOCAL_PORT ?? '3020';
if (!/^\d{4,5}$/.test(port) || Number(port) > 65535) throw Error('Invalid port');
const env = {...process.env, SIZUKU_LOCAL_ORIGIN: `http://127.0.0.1:${port}`, SIZUKU_GITHUB_TOKEN: token};
console.log(`ローカル同期: ${env.SIZUKU_LOCAL_ORIGIN}\n保存先: tndd/sizuku_storage (${env.SIZUKU_LOCAL_BRANCH ?? 'main'})`);
const production = process.argv.includes('--production');
const child = spawn(process.execPath, ['node_modules/next/dist/bin/next', production ? 'start' : 'dev', ...(production ? [] : ['--webpack']), '--hostname', '127.0.0.1', '--port', port], {env, stdio: 'inherit'});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('exit', code => process.exit(code ?? 1));
