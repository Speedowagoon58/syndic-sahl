// Install playwright-core in node_modules/complex-verification and run with Node from the project root.
import {createRequire} from "node:module";
import assert from "node:assert/strict";
const loadDependency = createRequire(new URL("../node_modules/complex-verification/package.json",import.meta.url));
const {chromium}=loadDependency("playwright-core");
const url=new URL("../public/al-amal.html",import.meta.url).href;
(async()=>{
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
for(const lang of ["en","fr","ar"]){
 const p=await browser.newPage();p.setDefaultTimeout(3500);
 const errors=[];p.on("pageerror",e=>errors.push(e.message));p.on("request",r=>{if(!r.url().startsWith("file:"))errors.push(r.url())});
 await p.goto(url+"?lang="+lang);
 for(const width of [1280,390,320]){
 await p.setViewportSize({width,height:850});
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
 await p.screenshot({path:"node_modules/complex-verification/"+lang+width+".png"});
 }
 await p.locator("main>nav:last-of-type button").nth(1).click();
 await p.pdf({preferCSSPageSize:true,path:"node_modules/complex-verification/Al-Amal-"+lang+".pdf"});
 await p.locator("main>nav:last-of-type button").first().click();
 const before=await p.locator("article").allTextContents();
 await p.locator("#list button").first().click();
 await p.locator("dialog input").fill("10.01");await p.locator("dialog .primary").click();
 assert.notDeepEqual(await p.locator("article").allTextContents(),before);
 await p.locator("main>nav:last-of-type button").last().click();
 await p.locator("[name=cost]").fill("100.01");await p.locator("[name=basis]").selectOption("1");
 await p.locator("#panel form button").click();
 await p.setViewportSize({width:1200,height:850});
 const pdf=await p.pdf({format:"A4",path:"node_modules/complex-verification/"+lang+".pdf"});
 console.log("pdf",pdf.length,"errors",errors);assert.deepEqual(errors,[]);
 await p.reload();assert.deepEqual(await p.locator("article").allTextContents(),before);await p.close()
}
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
