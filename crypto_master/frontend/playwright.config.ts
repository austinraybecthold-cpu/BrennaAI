import {defineConfig,devices} from "@playwright/test";
export default defineConfig({
 testDir:"./tests",
 use:{baseURL:"http://localhost:3000",trace:"retain-on-failure"},
 webServer:{command:"npm run start",url:"http://localhost:3000",reuseExistingServer:!process.env.CI},
 projects:[{name:"desktop",use:{...devices["Desktop Chrome"]}},
 {name:"tablet",use:{viewport:{width:768,height:1024}}}]
});
