// npm install --prefix node_modules/complex-verification --no-save --ignore-scripts @electric-sql/pglite@0.6.3
// node --import ./scripts/ts-loader.mjs tests/join-postgres.mjs
// Runs the join-request SQL (same statements as src/app/api/join and the workspace route) against real Postgres.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const load = createRequire(new URL("../node_modules/complex-verification/package.json", import.meta.url));
const { PGlite } = load("@electric-sql/pglite");
const db = new PGlite();
const ddl = readFileSync("src/lib/neon.ts", "utf8");
for (const name of ["buildings", "apartments", "memberships"]) {
  const body = ddl.split("create table if not exists syndic_" + name + " (")[1].split("`")[0];
  await db.exec("create table syndic_" + name + " (" + body);
}
const migration = ddl.match(/alter table syndic_buildings add column if not exists join_code text/)[0];
const index = ddl.match(/create unique index if not exists idx_syndic_buildings_join_code[^`]*/)[0];
await db.exec(migration + "; " + index);
const q = async (strings, ...args) => (await db.query(strings.reduce((s, v, i) => s + (i ? "$" + i : "") + v, ""), args)).rows;

await db.exec(`insert into syndic_buildings(id,owner_id,name,start_month,share_slug,trial_ends_at,join_code)
  values ('b1','owner','Atlas','2026-01','atlas',now(),'ABCD2345'), ('b2','owner2','Rif','2026-01','rif',now(),null);
  insert into syndic_apartments(id,building_id,unit_label) values ('a1','b1','Apt 1'),('a2','b1','Apt 2');`);
await assert.rejects(db.exec("update syndic_buildings set join_code='ABCD2345' where id='b2'"), /unique/i, "codes are unique");
await db.exec("update syndic_buildings set join_code=null where id='b2'");
await db.exec("insert into syndic_buildings(id,owner_id,name,start_month,share_slug,trial_ends_at) values ('b3','o','X','2026-01','x',now())");

// Same upsert as POST /api/join/[code]
const request = (email, userId, apt) => q`
  insert into syndic_memberships (id, building_id, email, clerk_user_id, role, apartment_id, display_name, invite_token, status, invited_by)
  values (${"mem-" + crypto.randomUUID().slice(0, 8)}, ${"b1"}, ${email}, ${userId}, 'tenant', ${apt}, ${"Sara"}, ${crypto.randomUUID()}, 'pending', null)
  on conflict (building_id, email) do update set
    clerk_user_id = excluded.clerk_user_id, role = 'tenant', apartment_id = excluded.apartment_id,
    display_name = case when excluded.display_name <> '' then excluded.display_name else syndic_memberships.display_name end,
    invite_token = excluded.invite_token, status = 'pending', created_at = now()
  where syndic_memberships.status in ('pending', 'revoked')`;
// Same access check as getUserBuildingMembership
const access = (userId) => q`select role from syndic_memberships where building_id = ${"b1"}
  and status not in ('revoked', 'pending') and clerk_user_id = ${userId} limit 1`;

await request("sara@x.ma", "u1", "a1");
assert.equal((await access("u1")).length, 0, "a pending request grants no access");
await request("sara@x.ma", "u1", "a2");
const rows = await q`select status, apartment_id from syndic_memberships where email = 'sara@x.ma'`;
assert.deepEqual(rows, [{ status: "pending", apartment_id: "a2" }], "a repeat request updates, never duplicates");

// approve_member
await q`update syndic_memberships set status = 'active', role = 'tenant', accepted_at = now(),
  apartment_id = coalesce(${null}, apartment_id) where email = 'sara@x.ma' and status = 'pending'`;
assert.equal((await access("u1"))[0].role, "tenant", "approval grants tenant access");
await request("sara@x.ma", "u1", "a1");
assert.equal((await q`select status, role from syndic_memberships where email='sara@x.ma'`)[0].status, "active", "a new request never downgrades an active member");

// An active syndic row can't be turned into a pending tenant
await db.exec("insert into syndic_memberships(id,building_id,email,clerk_user_id,role,invite_token,status) values ('m0','b1','boss@x.ma','owner','syndic','t0','active')");
await request("boss@x.ma", "owner", null);
assert.equal((await q`select role, status from syndic_memberships where id='m0'`)[0].role, "syndic");

// Declined (revoked) residents can ask again
await db.exec("update syndic_memberships set status='revoked' where email='sara@x.ma'");
await request("sara@x.ma", "u1", null);
assert.equal((await q`select status from syndic_memberships where email='sara@x.ma'`)[0].status, "pending");
console.log("join-postgres: all checks passed");
