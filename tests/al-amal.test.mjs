import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import assert from "node:assert/strict";
import test from "node:test";
const html=readFileSync(new URL("../public/al-amal.html",import.meta.url),"utf8");
test("Al Amal practice reconciles six months and isolates partial payments",()=>{
 const nodes={};
 const document={documentElement:{},querySelector:key=>nodes[key]??={value:""}};
 const script=html.split("<script>")[1].split("</script>")[0];
 const run=code=>runInNewContext(script+code,{document,location:{search:""},URLSearchParams,assert});
 run(`
 assert.equal(people.length,120);
 assert.equal(new Set(people.map(p=>p.name)).size,120);
 for(const m of months.keys()){
 const s=stats(-1,m);
 for(const k of Object.keys(s))assert.equal(s[k],sum(blocks.map((_,b)=>stats(b,m)[k])));
 assert.equal(s.closing,s.opening+s.collected-s.expenses);
 assert.equal(s.due,sum(people.map(p=>p.fee*(m+1)-sum(p.paid.slice(0,m+1)))));
 }
 const old=stats(-1,5),p=people.find(p=>p.paid[5]===0);
 p.paid[5]+=10001;
 assert.equal(stats(-1,5).due,old.due-10001);
 assert.equal(stats(-1,5).closing,old.closing+10001);
 for(const weighted of [true,false])assert.equal(sum(split(10001,[0,2,4],weighted).map(r=>r.value)),10001);
 reset();assert.deepEqual(stats(-1,5),old);
 for(lang of ["ar","en","fr"]){render();assert.ok(!app.innerHTML.includes("undefined"));assert.equal(document.documentElement.dir,lang==="ar"?"rtl":"ltr")}
 `);
});
