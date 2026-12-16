import {createRequire} from "node:module";
import {createServer} from "node:http";
import assert from "node:assert/strict";
import next from "next";
const {chromium}=createRequire(process.env.SIGNUP_DEPS || new URL("../node_modules/complex-verification/package.json",import.meta.url))("playwright-core");
const app=next({dir:process.cwd(),dev:false});
await app.prepare();
const server=createServer(app.getRequestHandler());
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
for(const [lang,multi,limit] of [["en",true,4],["ar",false,1],["fr",true,1]]){
 const page=await browser.newPage({viewport:{width:390,height:810}});
 page.setDefaultTimeout(5000);
 let payload;
 await page.addInitScript(l=>localStorage.setItem("syndicsahl_data_v1:locale",l),lang);
 await page.route("**/api/workspace",route=>{
   if(route.request().method()==="POST"){
     payload=route.request().postDataJSON();
     return route.fulfill({status:409,json:{ok:false}});
   }
   return route.fulfill({json:{mode:"neon",canCreateBuilding:true,accessGrant:{maxBuildings:limit,status:"approved",trialDays:90},buildings:[]}});
 });
 await page.goto("http://127.0.0.1:"+server.address().port);
 const form=page.locator("form").filter({has:page.locator("#setup-title")});
 const submit=()=>form.locator('button[type="submit"]').click();
 await form.locator("button").nth(multi?1:0).click();
 const inputs=form.locator("input");
 assert.equal(await inputs.count(),multi?3:2);
 await inputs.nth(0).fill("Atlas");
 await inputs.nth(1).fill("Rabat");
 if(multi)await inputs.nth(2).fill("3");
 await submit();
 if(limit===1&&multi){await form.locator('[role="alert"]').waitFor();assert.equal(payload,undefined);console.log(lang,"limit OK");continue}
 assert.equal(await form.locator("fieldset").count(),multi?3:1);
 await inputs.nth(multi?1:0).fill("12");
 await inputs.nth(multi?2:1).fill("200");
 if(multi){
   await inputs.nth(1).fill("8");
   await form.locator("fieldset button").first().click();
   await form.locator("fieldset").last().locator("input").nth(2).fill("250");
 }
 await submit();
 // Review totals use the app's money format (FR "5 200 MAD", EN "5,200 MAD", AR "5 200 درهم").
 assert.match(await form.innerText(),multi?/5[\s\u202f\u00a0,.]?200\s?(MAD|درهم)/:/2[\s\u202f\u00a0,.]?400\s?(MAD|درهم)/);
 await submit();
 await form.locator('[role="alert"]').waitFor();
 assert.equal(payload.action,"create_property");
 assert.equal(payload.payload.setup.blocks.length,multi?3:1);
 assert.equal(payload.payload.setup.complex,multi?"Atlas":"");
 const id=payload.payload.requestId;
 await submit();await page.waitForTimeout(300);
 assert.equal(payload.payload.requestId,id);
 console.log(lang,"review and retry OK");
}
}finally{await browser.close();server.close();await app.close()}
