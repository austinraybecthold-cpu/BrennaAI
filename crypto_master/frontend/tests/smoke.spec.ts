import {test,expect} from "@playwright/test";
const routes=["/","/login","/dashboard","/terminal","/war-room","/replay","/paper","/receipts","/settings","/pricing","/terms"];
for(const route of routes){
 test(`renders ${route}`,async({page})=>{
  const errors:string[]=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(route);
  await expect(page.locator("h1")).toBeVisible();
  expect(errors).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 });
}
test("command palette and theme",async({page})=>{
 await page.goto("/dashboard");
 await page.keyboard.press("Control+k");
 await expect(page.getByRole("dialog")).toBeVisible();
 await page.keyboard.press("Escape");
 await page.getByRole("button",{name:"Toggle theme"}).click();
 await expect(page.locator(".app")).toHaveClass(/light/);
});
