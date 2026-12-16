import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {createProperty} from "../src/lib/create-property.ts";
import {blankBlock,monthly,validSetup} from "../src/lib/quick-start.ts";
const {PGlite}=createRequire(process.env.SIGNUP_DEPS || new URL("../node_modules/complex-verification/package.json",import.meta.url))("@electric-sql/pglite");
const db=new PGlite();
const ddl=readFileSync("src/lib/neon.ts","utf8");
for(const name of ["buildings","apartments","memberships","audit_logs","access_grants"]){
 const sql=ddl.split("create table if not exists syndic_"+name+" (")[1].split("`")[0];
 await db.exec("create table syndic_"+name+" ("+sql)
}
await db.exec(`alter table syndic_buildings add column complex_name text default '';
insert into syndic_access_grants(id,email,status,max_buildings,access_token) values ('g','test@example.com','approved',3,'token')`);
const sql=(strings,...args)=>tx=>tx.query(strings.reduce((s,v,i)=>s+(i?'$'+i:'')+v,''),args).then(r=>r.rows);
sql.transaction=queries=>db.transaction(async tx=>{const rows=[];for(const q of queries)rows.push(await q(tx));return rows});
const owner={userId:"test",primaryEmail:"test@example.com",fullName:"Test"};
const grant={id:"g",status:"approved",trialDays:30};
const fixture=name=>({...blankBlock(name),units:"12",fee:"200"});
assert.equal(validSetup({complex:"",city:"Rabat",blocks:[blankBlock("A")]}),false);
const setup={complex:"Atlas",city:"Rabat",blocks:[fixture("A"),{...blankBlock("B"),units:"8",fee:"150",shop:"300"}]};
const single={...setup,complex:"",blocks:[fixture("C")]};
const save=async(d,id=crypto.randomUUID(),g=grant)=>(await createProperty(sql,owner,false,g,{setup:d,requestId:id})).status;
assert.equal(monthly(setup.blocks[1]),1500);
assert.equal(validSetup({...setup,blocks:[fixture("A"),fixture(" a ")]}),false);
assert.equal(await save(single,crypto.randomUUID(),null),403);
assert.equal(await save({...setup,blocks:single.blocks}),400);
await db.exec("alter table syndic_apartments add constraint reject_shop check(unit_label <> 'Magasin RDC')");
await assert.rejects(save(setup),/reject_shop/);
assert.equal((await db.query("select * from syndic_buildings")).rows.length,0);
await db.exec("alter table syndic_apartments drop constraint reject_shop");
const id=crypto.randomUUID();
assert.equal(await save(setup,id),200);
assert.equal(await save(setup,id),200);
assert.equal(await save(setup),409);
assert.equal(await save({...setup,complex:"Palm"}),409);
assert.equal(await save(single),200);
assert.equal(await save(single),409);
for(const [name,n] of Object.entries({buildings:3,memberships:3,apartments:33,audit_logs:3}))
 assert.equal((await db.query("select * from syndic_"+name)).rows.length,n);
await db.close();
console.log("Single, complex, retry, grant limit, unit counts and rollback passed");
