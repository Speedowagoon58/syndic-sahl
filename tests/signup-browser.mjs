import {createRequire} from "node:module";
import {createServer} from "node:http";
import assert from "node:assert/strict";
import next from "next";
import {mkdirSync} from "node:fs";
const {chromium}=createRequire(process.env.SIGNUP_DEPS || new URL("../node_modules/complex-verification/package.json",import.meta.url))("playwright-core");
const app=next({dir:process.cwd(),dev:false});
await app.prepare();
const server=createServer(app.getRequestHandler());
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const browser=await chromium.launch({channel:"chrome",headless:true});
const dir=process.env.SIGNUP_SHOTS || "node_modules/complex-verification/signup-shots";
mkdirSync(dir,{recursive:true});
try{
{
 const page=await browser.newPage();
 page.setDefaultTimeout(6000);
 const key="syndicsahl_data_v1";
 const old=JSON.stringify({buildings:[{id:"bld-atlas-casa",name:"Résidence Atlas"}]});
 await page.addInitScript(([k,v])=>localStorage.setItem(k,v),[key,old]);
 let failed=true;
 await page.route("**/api/workspace",r=>r.fulfill(failed?{status:503,json:{}}:{json:{mode:"neon",buildings:[],canCreateBuilding:false}}));
 await page.goto("http://127.0.0.1:"+server.address().port);
 await page.getByText("↻",{exact:false}).waitFor();
 assert.ok(!(await page.locator("body").innerText()).includes("Résidence Atlas"));
 failed=false;
 await page.getByText("↻",{exact:false}).click();
 await page.locator("main button").nth(1).waitFor();
 assert.ok(!(await page.locator("body").innerText()).includes("Résidence Atlas"));
 assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),old);
 await page.close();
 console.log("cached demo isolation and retry OK");
}
for(const lang of ["en","fr","ar"]){
 const page=await browser.newPage();
 page.setDefaultTimeout(5000);
 let grant=null;
 await page.addInitScript(l=>localStorage.setItem("syndicsahl_data_v1:locale",l),lang);
 await page.route("**/api/workspace",route=>route.fulfill({json:{mode:"neon",canCreateBuilding:grant?.status==="approved",accessGrant:grant,buildings:[]}}));
 await page.route("**/api/access-request",route=>{
   grant={...route.request().postDataJSON(),status:"pending"};
   return route.fulfill({json:{ok:true,status:"pending",grant}});
 });
 const base="http://127.0.0.1:"+server.address().port;
 await page.goto(base);
 const shots=async stage=>{
   await page.waitForTimeout(stage==="home"||stage==="resume"?1700:80);
   assert.equal(await page.locator("header").first().evaluate(el=>getComputedStyle(el).display),"flex");
   for(const width of [320,390,768,1440]){
     await page.setViewportSize({width,height:width<500?844:900});
     await page.waitForTimeout(150);
     const bad=await page.evaluate(()=>[...document.querySelectorAll("html,body,header,main,button,input,form")].filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>[el.tagName,el.scrollWidth,el.clientWidth]));
     assert.deepEqual(bad,[],stage+width+lang);
     if(width!==768)await page.screenshot({path:dir+"/"+lang+"-"+width+"-"+stage+".png",fullPage:true});
   }
 };
 const choices=page.locator("main button");
 await choices.nth(1).waitFor();
 await shots("home");
 await choices.first().click();
 assert.equal(await page.locator('input[type=number]').count(),1);
 await page.locator("main button").first().click();
 await choices.nth(1).click();
 assert.equal(await page.locator('input[type=number]').count(),2);
 await page.locator("#access-building").fill("Atlas");
 await page.locator('input[type=number]').first().fill("3");
 assert.equal(await page.locator("#access-units").inputValue(),"");
 await page.locator("#access-units").fill("12");
 await page.locator("#access-city").fill("Rabat");
 await shots("complex");
 await page.locator('form button[type=submit]').click();
 await page.waitForFunction(()=>!document.querySelector("#access-building"));
 assert.equal(grant.requestedBuildings,3);
 await shots("pending");
 grant={...grant,status:"approved",maxBuildings:3,trialDays:90};
 await page.reload(); await page.locator("#setup-title").waitFor();
 assert.equal(await page.locator("form input").first().inputValue(),"Atlas");
 await shots("resume");
 await page.locator("form button[type=submit]").click();
 assert.equal(await page.locator("fieldset").count(),3);
 for(const row of await page.locator("fieldset").all()){
   const fee=row.locator("input").nth(2);
   assert.equal(await fee.inputValue(),"");await fee.fill("200");
 }
 await shots("details");
 await page.locator("form button[type=submit]").click();
 await shots("review");
 console.log(lang,"complete");await page.close();
}
}finally{await browser.close();server.close();await app.close()}
