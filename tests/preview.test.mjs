import test from 'node:test';
import assert from 'node:assert/strict';
for(const env of ['preview','production','development',''])test(`synthetic auto-display only in preview: ${env||'unset'}`,async()=>{process.env.VERCEL_ENV=env;const {default:config}=await import(`../next.config.ts?env=${env}`);assert.equal(config.env.NEXT_PUBLIC_SIZUKU_PREVIEW,env==='preview'?'true':'false');});
