import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./e2e',use:{baseURL:'http://127.0.0.1:3018',viewport:{width:390,height:844}},webServer:{command:'npm run start -- --hostname 127.0.0.1 --port 3018',url:'http://127.0.0.1:3018',reuseExistingServer:false},reporter:'list'});
