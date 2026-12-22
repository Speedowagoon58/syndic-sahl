// npm install --prefix node_modules/complex-verification --no-save --ignore-scripts @electric-sql/pglite@0.6.3
// node --import ./scripts/ts-loader.mjs tests/complex-postgres.mjs
import { createRequire } from "node:module";
const loadTestDependency = createRequire(new URL("../node_modules/complex-verification/package.json", import.meta.url));
const { PGlite } = loadTestDependency("@electric-sql/pglite");
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { postComplex } from "../src/lib/post-complex.ts";
import { allocate } from "../src/lib/allocation.ts";
const db = new PGlite();
const ddl=readFileSync("src/lib/neon.ts","utf8");
for(const name of ["buildings","apartments","payments","expenses","announcements","audit_logs"]){
 const sql=ddl.split("create table if not exists syndic_"+name+" (")[1].split("`")[0];
 await db.exec("create table syndic_"+name+" ("+sql)
}
await db.exec(`alter table syndic_buildings add column complex_name text default 'Atlas';
insert into syndic_buildings(id,owner_id,name,start_month,share_slug,trial_ends_at)
 select i::text,'owner','Block','2026-01',i::text,now()+interval '1 day' from generate_series(1,5) i;
insert into syndic_apartments(id,building_id,unit_label)
 select i::text,((i-1)%5+1)::text,'Lot' from generate_series(1,120) i;`)
const query=async(strings,...args)=>(await db.query(strings.reduce((s,v,i)=>s+(i?'$'+i:'')+v,''),args)).rows
const parts=allocate(10001,'units',Array.from({length:5},(_,i)=>({id:String(i+1),weight:24})))
const input={kind:'expense',title:'Gate',category:'autre',date:'2026-12-01',requestId:crypto.randomUUID(),complex:'atlas',method:'units',total:10001,parts}
const post=async(p={},owner='owner',allowed=async()=>true)=>(await postComplex(query,{userId:owner},allowed,{...input,...p})).status
assert.equal(await post({},'foreign'),403)
assert.equal(await post({},'owner',async id=>id!=='3'),402)
assert.equal(await post({total:10002}),400)
await db.exec("update syndic_apartments set active=false where id='1'")
assert.equal(await post(),409)
await db.exec("update syndic_apartments set active=true")
await db.exec("update syndic_buildings set complex_name='Elsewhere' where id='2'")
assert.equal(await post(),409)
await db.exec("update syndic_buildings set complex_name='Atlas'")
await db.exec("alter table syndic_expenses add constraint simulate_failure check (building_id <> '3')")
await assert.rejects(post(), /simulate_failure/)
assert.equal((await query`select * from syndic_expenses`).length,0)
assert.equal((await query`select * from syndic_audit_logs`).length,0)
await db.exec("alter table syndic_expenses drop constraint simulate_failure")
assert.equal(await post(),200)
assert.equal(await post(),409)
assert.equal(await post({kind:'notice',body:'Hello',requestId:crypto.randomUUID()}),200)
const [result]=await query`select sum(amount)::text as total,count(*)::int as n,(select count(*)::int from syndic_announcements) as notices,(select count(*)::int from syndic_audit_logs) as logs from syndic_expenses`
console.log(result)
assert.deepEqual(result,{total:'100.01',n:5,notices:5,logs:10})
const reverse = {kind:"reverse",ref:"cx-"+input.requestId+"-",ids:parts.map(p=>p.id)}
assert.equal(await post(reverse,"foreign"),403)
assert.equal(await post(reverse,"owner",async id=>id!=="1"),402)
assert.equal(await post(reverse),200)
assert.equal((await query`select * from syndic_expenses`).length,0)
query.transaction=async(queries)=>{const out=[];for(const q of queries)out.push(await q);return out};
const {insertReceipts, validReceipt} = await import("../src/lib/receipt-write.ts");
const receipt = {id:"p1",buildingId:"1",apartmentId:"1",monthKey:"2026-11",amount:200.01,
  method:"cash",note:"original",receiptNumber:"REC-1",paidAt:"2026-11-01T00:00:00.000Z"};
const other = {...receipt,id:"p2",monthKey:"2026-10",receiptNumber:"REC-2"};
const duplicate = {...receipt,id:"p3",amount:250,receiptNumber:"REC-3"};
assert.ok(validReceipt(receipt));
assert.ok(!validReceipt({...receipt,amount:1.234}));
assert.equal(await insertReceipts(query,[receipt]),"inserted");
assert.equal(await insertReceipts(query,[receipt]),"replayed");
assert.equal(await insertReceipts(query,[duplicate]),"conflict");
assert.equal(await insertReceipts(query,[{...receipt,note:"edited"}]),"conflict");
assert.equal(await insertReceipts(query,[other,duplicate]),"conflict");
assert.equal((await query`select * from syndic_payments`).length,1);
const third = {...duplicate,monthKey:"2026-12"};
assert.equal(await insertReceipts(query,[other,third]),"inserted");
assert.equal(await insertReceipts(query,[third,other]),"replayed");
await query`delete from syndic_payments where id='p2'`;
const originals = await query`select id,amount::text,receipt_number,note from syndic_payments order by id`;
assert.equal(originals.length,2);
assert.deepEqual(originals[0],{id:"p1",amount:"200.01",receipt_number:"REC-1",note:"original"});
console.log("Receipt preservation, retries, batch rollback and cancellation passed");
await db.close()
