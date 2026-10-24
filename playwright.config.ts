import {defineConfig} from '@playwright/test';
// CI runs on a Raspberry Pi 5. Its slower storage widens every "UI moved before
// the IndexedDB write landed" race, so one retry absorbs timing flakes while the
// explicit persistence waits in the specs keep real regressions deterministic.
const ci=!!process.env.CI;
// The Pi 5 runner has 4 cores and ~7Gi free; the suite was built around 2 workers, which
// leaves a core idle while the whole run is CPU-bound. Three workers on CI uses the fourth
// core for the bottleneck (Chromium + React render) without over-subscribing it.
const workers=ci?3:undefined;
export default defineConfig({testDir:'./e2e',workers,retries:ci?1:0,timeout:ci?60000:30000,use:{baseURL:'http://127.0.0.1:3018',viewport:{width:390,height:844}},webServer:{command:'npm run start -- --hostname 127.0.0.1 --port 3018',url:'http://127.0.0.1:3018',reuseExistingServer:false},reporter:'list'});
