// node --import ./scripts/ts-loader.mjs tests/api-postgres.mjs
// Security, privacy and money rules, checked through the real API routes. See tests/api-harness.mjs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addUser, call, check, db, finish, sql } from "./api-harness.mjs";

const workspace = await import("../src/app/api/workspace/route.ts");
const portal = await import("../src/app/api/public/[slug]/route.ts");
const receiptRoute = await import("../src/app/api/receipt/[id]/route.ts");
const accessRequest = await import("../src/app/api/access-request/route.ts");
const adminAccess = await import("../src/app/api/admin/access/route.ts");

const post = (user, action, payload) =>
  call(user, workspace, "POST", { path: "/api/workspace", body: { action, payload } });
const load = async (user) => (await call(user, workspace, "GET", { path: "/api/workspace" })).body;
const one = async (query) => (await query)[0];

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const SVG = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciLz4=";
const DAY = 86_400_000;

const founder = addUser("user_founder", ["founder@example.test"], "Founder");
const owner = addUser("user_owner", ["owner@example.test"], "Owner A");
const rival = addUser("user_rival", ["rival@example.test"], "Rival");
const helper = addUser("user_helper", ["helper@example.test"], "Helper");
const tenant = addUser("user_tenant", ["tenant@example.test"], "Tenant One");
const unlinked = addUser("user_unlinked", ["unlinked@example.test"], "Tenant Unlinked");
const nobody = addUser("user_nobody", ["nobody@example.test"], "Nobody");

// The tables as they were before months could be paid in parts, so every check below runs on an upgraded database.
const ddl = readFileSync(new URL("../src/lib/neon.ts", import.meta.url), "utf8");
const tableDdl = (name) => ddl.split(`create table if not exists syndic_${name} (`)[1].split("`")[0];
await db.exec(`create table syndic_buildings (${tableDdl("buildings")};
  create table syndic_apartments (${tableDdl("apartments").replace(/^.*fee_history.*\n/m, "")};
  create table syndic_payments (${tableDdl("payments").trimEnd().replace(/\)$/, ", unique (apartment_id, month_key))")}`);
const uniqueMonth = () => sql`select 1 from pg_constraint where conrelid = 'syndic_payments'::regclass and conname = 'syndic_payments_apartment_id_month_key_key'`;
assert.equal((await uniqueMonth()).length, 1);

// First load creates the rest of the schema, and upgrades these tables, through the app's own code.
await load(nobody);
assert.equal((await uniqueMonth()).length, 0);

const future = new Date(Date.now() + 60 * DAY).toISOString();
async function addBuilding(id, ownerId, email) {
  await sql`insert into syndic_buildings (id, owner_id, name, city, start_month, rib, share_slug, share_pin, trial_ends_at)
    values (${id}, ${ownerId}, ${"Residence " + id}, 'Tanger', '2026-10', 'RIB-ORIGINAL', ${"slug-" + id}, '4321', ${future})`;
  await sql`insert into syndic_memberships (id, building_id, email, clerk_user_id, role, invite_token, status)
    values (${"mem-" + id}, ${id}, ${email}, ${ownerId}, 'syndic', ${"tok-" + id}, 'active')`;
  for (const n of [1, 2]) {
    await sql`insert into syndic_apartments (id, building_id, unit_label, resident_name, phone, monthly_fee, sort_order)
      values (${`${id}-apt${n}`}, ${id}, ${`Apt ${n}`}, ${`Resident ${n}`}, ${`066100000${n}`}, 250, ${n})`;
  }
}
await addBuilding("A", owner, "owner@example.test");
await addBuilding("B", rival, "rival@example.test");
for (const [id, email, user, role, apt] of [
  ["mem-helper", "helper@example.test", helper, "assistant", null],
  ["mem-tenant", "tenant@example.test", tenant, "tenant", "A-apt1"],
  ["mem-unlinked", "unlinked@example.test", unlinked, "tenant", null],
]) {
  await sql`insert into syndic_memberships (id, building_id, email, clerk_user_id, role, apartment_id, invite_token, status)
    values (${id}, 'A', ${email}, ${user}, ${role}, ${apt}, ${"tok-" + id}, 'active')`;
}

const payment = (over = {}) => ({
  id: "pay-1", buildingId: "A", apartmentId: "A-apt1", monthKey: "2026-10", amount: 250,
  method: "cash", receiptNumber: "REC-2026-0001", note: "note apt 1", paidAt: "2026-10-05T10:00:00.000Z", ...over,
});
assert.equal((await post(owner, "record_payment", { payment: payment() })).status, 200);
assert.equal((await post(owner, "record_payment", { payment: payment({
  id: "pay-2", apartmentId: "A-apt2", receiptNumber: "REC-2026-0002", note: "note apt 2" }) })).status, 200);

console.log("\n# Identity");
await check("an unverified address never gives founder rights", async () => {
  const impostor = addUser("user_impostor", ["impostor@example.test", { email: "founder@example.test", verified: false }]);
  assert.equal((await load(impostor)).isFounder, false);
  assert.equal((await post(impostor, "admin_update_building_plan", { buildingId: "A", planStatus: "active", planExpiresAt: future })).status, 403);
  assert.equal((await load(founder)).isFounder, true);
});
await check("an unverified address never activates someone else's invitation", async () => {
  assert.equal((await post(owner, "invite_member", { buildingId: "A", email: "guest@example.test", role: "tenant", apartmentId: "A-apt2" })).status, 200);
  const thief = addUser("user_thief", ["thief@example.test", { email: "guest@example.test", verified: false }]);
  assert.deepEqual((await load(thief)).buildings, []);
  assert.equal((await one(sql`select status from syndic_memberships where email = 'guest@example.test'`)).status, "invited");
  const guest = addUser("user_guest", ["guest@example.test"]);
  assert.equal((await load(guest)).buildings.length, 1);
});
await check("an access request needs a verified address and never shares a placeholder one", async () => {
  const ghost = addUser("user_ghost", [{ email: "ghost@example.test", verified: false }]);
  const res = await call(ghost, accessRequest, "POST", { path: "/api/access-request", body: { buildingName: "X" } });
  assert.equal(res.status, 400);
  assert.equal(res.body.error, "verified_email_required");
  assert.equal((await sql`select 1 from syndic_access_grants where email like '%.local'`).length, 0);
});
await check("a grant only binds to an account that verified the address", async () => {
  const squatter = addUser("user_squatter", ["squatter@example.test", { email: "client@example.test", verified: false }]);
  const res = await call(founder, adminAccess, "POST", { path: "/api/admin/access",
    body: { action: "grant_access", payload: { email: "client@example.test", userId: squatter } } });
  assert.equal(res.status, 200);
  assert.equal(res.body.grant.clerkUserId, null);
});

console.log("\n# Isolation between buildings");
const building = (over = {}) => ({
  id: "NEW", name: "New", city: "Rabat", defaultMonthlyFee: 200, openingBalance: 0, startMonth: "2026-12",
  rib: "", shareSlug: "new", sharePin: "", showNamesPublicly: false, createdAt: new Date().toISOString(), ...over,
});
await check("create_building cannot attach the caller to an existing building", async () => {
  await sql`insert into syndic_access_grants (id, email, status, access_token, max_buildings) values ('g-rival', 'rival@example.test', 'approved', 'g-tok', 5)`;
  const res = await post(rival, "create_building", { building: building({ id: "A", shareSlug: "takeover" }), apartments: [] });
  assert.equal(res.status, 409);
  assert.equal((await sql`select 1 from syndic_memberships where building_id = 'A' and clerk_user_id = ${rival}`).length, 0);
  assert.equal((await load(rival)).buildings.some((b) => b.id === "A"), false);
});
await check("create_building still works, all or nothing, for an approved syndic", async () => {
  const unit = (n, over = {}) => ({ id: `NEW-${n}`, buildingId: "NEW", unitLabel: `Apt ${n}`, residentName: "", phone: "", monthlyFee: 0, active: true, sortOrder: n, ...over });
  assert.equal((await post(rival, "create_building", { building: building(), apartments: [unit(1), unit(2, { monthlyFee: "abc" })] })).status, 400);
  assert.equal((await sql`select 1 from syndic_buildings where id = 'NEW'`).length, 0);
  const res = await post(rival, "create_building", { building: building(), apartments: [unit(1), unit(2)] });
  assert.equal(res.status, 200);
  assert.ok(res.body.shareSlug);
  assert.equal((await sql`select 1 from syndic_apartments where building_id = 'NEW'`).length, 2);
  assert.equal((await load(rival)).myRoles.NEW, "syndic");
});
await check("create_building without a grant is refused", async () => {
  const res = await post(nobody, "create_building", { building: building({ id: "NOPE", shareSlug: "nope" }), apartments: [] });
  assert.equal(res.status, 403);
  assert.equal(res.body.error, "access_required");
});
await check("an announcement cannot be overwritten from another building", async () => {
  const notice = { id: "ann-1", buildingId: "A", title: "AG", body: "Samedi", category: "ag", pinned: false };
  assert.equal((await post(owner, "create_announcement", notice)).status, 200);
  assert.equal((await post(rival, "create_announcement", { ...notice, buildingId: "B", title: "Hacked", body: "Hacked" })).status, 409);
  assert.equal((await one(sql`select title from syndic_announcements where id = 'ann-1'`)).title, "AG");
  assert.equal((await post(owner, "create_announcement", notice)).status, 200, "a retry of the same notice is accepted");
});
await check("add_apartments never writes half a batch", async () => {
  const unit = (id, over = {}) => ({ id, buildingId: "A", unitLabel: id, residentName: "", phone: "", monthlyFee: 250, billingCycle: "monthly", active: true, sortOrder: 9, ...over });
  assert.equal((await post(owner, "add_apartments", { apartments: [unit("half-1"), unit("half-2", { unitLabel: "" })] })).status, 400);
  assert.equal((await post(owner, "add_apartments", { apartments: [unit("half-1"), unit("half-2", { monthlyFee: -5 })] })).status, 400);
  assert.equal((await sql`select 1 from syndic_apartments where id like 'half-%'`).length, 0);
  assert.equal((await post(owner, "add_apartments", { apartments: [unit("ok-1"), unit("ok-2", { monthlyFee: 0 })] })).status, 200);
  assert.equal((await sql`select 1 from syndic_apartments where id like 'ok-%'`).length, 2);
  await sql`delete from syndic_apartments where id like 'ok-%'`;
});

console.log("\n# Resident privacy");
await check("a resident never receives neighbours' names, phones, notes or admin data", async () => {
  await sql`insert into syndic_subscription_requests (id, building_id, building_name, reference_code, plan, amount_mad, channel, proof_photo_url)
    values ('sr-0', 'A', 'A', 'SYN-A', 'annual', 1200, 'virement', ${PNG})`;
  const view = await load(tenant);
  const text = JSON.stringify(view);
  assert.equal(text.includes("0661000002"), false, "neighbour phone");
  assert.equal(text.includes("Resident 2"), false, "neighbour name");
  assert.equal(text.includes("note apt 2"), false, "neighbour payment note");
  assert.equal(view.subscriptionRequests.length, 0, "subscription requests");
  assert.equal(view.buildings[0].sharePin, "", "portal PIN");
  const own = view.apartments.find((a) => a.id === "A-apt1");
  assert.equal(own.residentName, "Resident 1");
  assert.equal(own.phone, "0661000001");
  assert.ok(view.payments.some((p) => p.id === "pay-1" && p.note === "note apt 1"));
});
await check("the syndic and assistant still receive everything they manage", async () => {
  for (const user of [owner, helper]) {
    const view = await load(user);
    assert.equal(view.apartments.find((a) => a.id === "A-apt2").phone, "0661000002");
    assert.equal(view.payments.find((p) => p.id === "pay-2").note, "note apt 2");
    assert.equal(view.buildings[0].sharePin, "4321");
    assert.equal(view.subscriptionRequests.length, 1);
  }
});
await check("the resident portal hides other apartments' payment notes", async () => {
  const view = (await call(tenant, portal, "GET", { params: { slug: "slug-A" } })).body;
  assert.equal(view.payments.find((p) => p.id === "pay-2").note, "");
  assert.equal(view.payments.find((p) => p.id === "pay-1").note, "note apt 1");
  assert.equal(view.apartments.length, 2);
});
await check("a receipt shows its resident only to that resident and the managers", async () => {
  const open = (user, id) => call(user, receiptRoute, "GET", { params: { id } });
  assert.equal((await open(tenant, "pay-1")).body.apartment.residentName, "Resident 1");
  assert.equal((await open(tenant, "pay-2")).status, 403);
  assert.equal((await open(owner, "pay-2")).body.apartment.residentName, "Resident 2");
  const other = await open(unlinked, "pay-2");
  assert.equal(JSON.stringify(other.body).includes("Resident 2"), false);
  assert.equal(JSON.stringify(other.body).includes("note apt 2"), false);
  assert.equal((await open(nobody, "pay-1")).status, 403);
});
await check("a ticket rejects SVG and foreign apartments, and uses the resident's own unit", async () => {
  const ticket = { buildingId: "A", title: "Fuite", description: "", category: "plomberie", unitLabel: "Apt 99" };
  assert.equal((await post(tenant, "create_ticket", { ...ticket, id: "t-svg", photoUrl: SVG })).status, 400);
  assert.equal((await post(owner, "create_ticket", { ...ticket, id: "t-foreign", apartmentId: "B-apt1" })).status, 400);
  assert.equal((await post(tenant, "create_ticket", { ...ticket, id: "t-own", apartmentId: "A-apt2" })).status, 200);
  const row = await one(sql`select apartment_id, unit_label from syndic_tickets where id = 't-own'`);
  assert.deepEqual(row, { apartment_id: "A-apt1", unit_label: "Apt 1" });
});

console.log("\n# Money");
await check("two receipts of one building never share a number", async () => {
  const res = await post(owner, "record_payment", { payment: payment({ id: "pay-3", monthKey: "2026-11" }) });
  assert.equal(res.status, 409);
  assert.equal(res.body.error, "receipt_number_taken");
  assert.equal((await post(owner, "record_payment", { payment: payment({ id: "pay-3", monthKey: "2026-11", receiptNumber: "REC-2026-0003" }) })).status, 200);
  const other = payment({ id: "pay-b", buildingId: "B", apartmentId: "B-apt1" });
  assert.equal((await post(rival, "record_payment", { payment: other })).status, 200, "another building has its own sequence");
});
await check("a month that is fully paid refuses another payment, and a retry is accepted", async () => {
  const dup = await post(owner, "record_payment", { payment: payment({ id: "pay-dup", receiptNumber: "REC-2026-0099" }) });
  assert.equal(dup.status, 409);
  assert.equal(dup.body.error, "payment_conflict");
  assert.equal((await post(owner, "record_payment", { payment: payment() })).status, 200);
});

const part = (n, amount, over = {}) => payment({
  id: `part-${n}`, apartmentId: "A-apt2", monthKey: "2026-11", amount, receiptNumber: `REC-2026-1${String(n).padStart(3, "0")}`,
  note: `part ${n}`, paidAt: `2026-11-0${n}T10:00:00.000Z`, ...over,
});
const partsOf = async (month, apt = "A-apt2") =>
  (await sql`select id, amount::float8 as amount from syndic_payments where apartment_id = ${apt} and month_key = ${month} order by paid_at`)
    .map((p) => [p.id, p.amount]);
await check("a month can be paid in several parts, never beyond its fee", async () => {
  assert.equal((await post(owner, "record_payment", { payment: part(1, 100) })).status, 200);
  const tooMuch = await post(owner, "record_payment", { payment: part(2, 150.01) });
  assert.equal(tooMuch.status, 409);
  assert.equal(tooMuch.body.error, "payment_conflict");
  assert.equal((await post(owner, "record_payment", { payment: part(2, 99.5) })).status, 200);
  assert.equal((await post(owner, "record_payment", { payment: part(2, 99.5) })).status, 200, "a retry of a part is not a second payment");
  assert.equal((await post(owner, "record_payment", { payment: part(3, 50.5) })).status, 200);
  assert.equal((await post(owner, "record_payment", { payment: part(4, 0.01) })).status, 409);
  assert.deepEqual(await partsOf("2026-11"), [["part-1", 100], ["part-2", 99.5], ["part-3", 50.5]]);
});
await check("a batch with one refused month saves nothing", async () => {
  const res = await post(owner, "record_payments_batch", { payments: [part(5, 250, { monthKey: "2026-12" }), part(6, 10)] });
  assert.equal(res.status, 409);
  assert.deepEqual(await partsOf("2026-12"), []);
  const twice = await post(owner, "record_payments_batch", { payments: [part(5, 250, { monthKey: "2026-12" }), part(6, 250, { monthKey: "2026-12" })] });
  assert.equal(twice.status, 409);
  assert.deepEqual(await partsOf("2026-12"), []);
});
await check("cancelling one part reopens only that amount", async () => {
  assert.equal((await post(owner, "cancel_payment", { paymentId: "part-2" })).status, 200);
  assert.deepEqual(await partsOf("2026-11"), [["part-1", 100], ["part-3", 50.5]]);
  assert.equal((await post(owner, "record_payment", { payment: part(7, 100) })).status, 409);
  assert.equal((await post(owner, "record_payment", { payment: part(7, 99.5) })).status, 200);
});
await check("a receipt says what was left when it was issued, only to those allowed to see it", async () => {
  const receipt = (user, id) => call(user, receiptRoute, "GET", { path: `/api/receipt/${id}`, params: { id } });
  assert.deepEqual((await receipt(owner, "part-1")).body.month, { due: 250, paidToDate: 100, remaining: 150 });
  assert.deepEqual((await receipt(owner, "part-7")).body.month, { due: 250, paidToDate: 250, remaining: 0 });
  const neighbour = await receipt(tenant, "part-1");
  assert.equal(neighbour.status, 403);
  assert.equal(neighbour.body.month, undefined);
});
const unit = async (id) => (await load(owner)).apartments.find((a) => a.id === id);
await check("a new fee starts at the chosen month, and earlier months keep the old one", async () => {
  const before = await unit("A-apt2");
  assert.deepEqual(before.feeHistory, []);
  assert.equal((await post(owner, "update_apartment", { apartment: { ...before, monthlyFee: 300 }, feeFrom: "soon" })).status, 400);
  assert.equal((await post(owner, "update_apartment", { apartment: { ...before, monthlyFee: 300 }, feeFrom: "2026-12" })).status, 200);
  const after = await unit("A-apt2");
  assert.deepEqual([after.monthlyFee, after.feeHistory], [300, [{ until: "2026-11", fee: 250 }]]);
  assert.equal((await post(owner, "record_payment", { payment: part(8, 50) })).status, 409, "November still owes 250, not 300");
  assert.equal((await post(owner, "record_payment", { payment: part(8, 100, { monthKey: "2026-12" }) })).status, 200);
  assert.equal((await post(owner, "record_payment", { payment: part(9, 200, { monthKey: "2026-12" }) })).status, 200, "December owes 300");
});
await check("editing a name from an out-of-date screen can't bring the old fee back", async () => {
  const stale = { ...(await unit("A-apt2")), monthlyFee: 250, residentName: "Renamed" };
  assert.equal((await post(owner, "update_apartment", { apartment: stale, feeFrom: null })).status, 200);
  const after = await unit("A-apt2");
  assert.deepEqual([after.residentName, after.monthlyFee, after.feeHistory], ["Renamed", 300, [{ until: "2026-11", fee: 250 }]]);
});
await check("without a chosen month, a new fee never touches a month already paid", async () => {
  const apt = await unit("A-apt2");
  assert.equal((await post(owner, "update_apartment", { apartment: { ...apt, monthlyFee: 350 } })).status, 200);
  const { feeHistory } = await unit("A-apt2");
  assert.deepEqual(feeHistory[0], { until: "2026-11", fee: 250 });
  assert.equal(feeHistory[1].fee, 300);
  assert.ok(feeHistory[1].until >= "2026-12", "December is paid at 300");
});
await check("the resident portal gets the fee history it needs, without neighbours' notes", async () => {
  const res = await call(tenant, portal, "GET", { path: "/api/public/slug-A", params: { slug: "slug-A" } });
  assert.equal(res.status, 200);
  assert.equal(res.body.apartments.find((a) => a.id === "A-apt2").feeHistory.length, 2);
  assert.equal(res.body.payments.filter((p) => p.apartmentId === "A-apt2" && p.note).length, 0);
});
await check("payments and expenses only accept known methods, categories and real dates", async () => {
  assert.equal((await post(owner, "record_payment", { payment: payment({ id: "pay-x", monthKey: "2026-12", receiptNumber: "REC-2026-0050", method: "bitcoin" }) })).status, 400);
  const expense = { id: "exp-1", buildingId: "A", category: "ascenseur", amount: 300, expenseDate: "2026-11-02", description: "Maintenance", receiptPhotoUrl: null, createdAt: new Date().toISOString() };
  assert.equal((await post(owner, "add_expense", { expense: { ...expense, category: "casino" } })).status, 400);
  assert.equal((await post(owner, "add_expense", { expense: { ...expense, expenseDate: "2026-13-40" } })).status, 400);
  assert.equal((await post(owner, "add_expense", { expense })).status, 200);
});
await check("a subscription request takes its price, name and status from the server", async () => {
  const request = { id: "sr-1", buildingId: "A", buildingName: "Fake", referenceCode: "SYN-X", plan: "annual", amountMAD: 1, channel: "virement", proofPhotoUrl: null, note: "", status: "approved", createdAt: new Date().toISOString() };
  assert.equal((await post(owner, "submit_subscription_request", { request: { ...request, id: "sr-bad", plan: "free" } })).status, 400);
  assert.equal((await post(owner, "submit_subscription_request", { request })).status, 200);
  const row = await one(sql`select status, amount_mad::text as amount, building_name as name from syndic_subscription_requests where id = 'sr-1'`);
  assert.deepEqual(row, { status: "pending", amount: "1200.00", name: "Residence A" });
});
await check("approving a request starts the plan in the same step and keeps the remaining days", async () => {
  const res = await post(founder, "update_subscription_request", { requestId: "sr-1", status: "approved" });
  assert.equal(res.status, 200);
  const row = await one(sql`select plan_status, plan_expires_at from syndic_buildings where id = 'A'`);
  assert.equal(row.plan_status, "active");
  const inMonths = (n) => { const d = new Date(); d.setUTCMonth(d.getUTCMonth() + n); return d; };
  assert.ok(Math.abs(new Date(row.plan_expires_at) - inMonths(12)) < 2 * DAY, String(row.plan_expires_at));
  assert.ok(Math.abs(new Date(res.body.planExpiresAt) - new Date(row.plan_expires_at)) < 1000);
  const again = await post(founder, "update_subscription_request", { requestId: "sr-1", status: "approved" });
  assert.equal(again.status, 200);
  const after = await one(sql`select plan_expires_at from syndic_buildings where id = 'A'`);
  assert.equal(+new Date(after.plan_expires_at), +new Date(row.plan_expires_at), "approving twice adds nothing");
  const renewal = { id: "sr-2", buildingId: "A", plan: "semi_annual", channel: "cashplus", proofPhotoUrl: null, note: "" };
  assert.equal((await post(owner, "submit_subscription_request", { request: renewal })).status, 200);
  const renewed = await post(founder, "update_subscription_request", { requestId: "sr-2", status: "approved" });
  assert.ok(Math.abs(new Date(renewed.body.planExpiresAt) - inMonths(18)) < 3 * DAY, "an early renewal keeps the paid time that is left");
});
await check("an older app's follow-up plan call cannot shorten what the approval gave", async () => {
  const before = await one(sql`select plan_expires_at from syndic_buildings where id = 'A'`);
  const short = new Date(Date.now() + 365 * DAY).toISOString();
  assert.equal((await post(founder, "admin_update_building_plan", { buildingId: "A", planStatus: "active", trialEndsAt: future, planExpiresAt: short })).status, 200);
  const after = await one(sql`select plan_expires_at from syndic_buildings where id = 'A'`);
  assert.equal(+new Date(after.plan_expires_at), +new Date(before.plan_expires_at));
});
await check("a change of bank details is written in the history", async () => {
  const current = (await load(helper)).buildings[0];
  assert.equal((await post(helper, "update_building", { building: { ...current, rib: "RIB-CHANGED" } })).status, 200);
  const row = await one(sql`select summary from syndic_audit_logs where building_id = 'A' and action = 'update_building' order by created_at desc limit 1`);
  assert.match(row.summary, /RIB-ORIGINAL/);
  assert.match(row.summary, /RIB-CHANGED/);
});

console.log("\n# Photos");
await check("the workspace sends links to photos, not the photos themselves", async () => {
  const expense = { id: "exp-photo", buildingId: "A", category: "autre", amount: 10, expenseDate: "2026-11-03", description: "Photo", receiptPhotoUrl: PNG, createdAt: new Date().toISOString() };
  assert.equal((await post(owner, "add_expense", { expense })).status, 200);
  const view = await load(owner);
  assert.equal(JSON.stringify(view).includes("base64,"), false);
  const link = view.expenses.find((e) => e.id === "exp-photo").receiptPhotoUrl;
  assert.match(link, /^https:\/\/app\.example\.test\/api\/photo\//);
  assert.equal(view.expenses.find((e) => e.id === "exp-1").receiptPhotoUrl, null);
});
await check("a photo opens with its signed link or a member's session, and never otherwise", async () => {
  const photo = await import("../src/app/api/photo/[kind]/[id]/route.ts");
  const link = new URL((await load(owner)).expenses.find((e) => e.id === "exp-photo").receiptPhotoUrl);
  const open = (user, path, id = "exp-photo", kind = "expense") => call(user, photo, "GET", { path, params: { kind, id } });
  const signed = await open(null, link.pathname + link.search);
  assert.equal(signed.status, 200);
  assert.equal(signed.headers.get("content-type"), "image/png");
  assert.equal(signed.body.toString("base64"), PNG.split(",")[1]);
  assert.equal((await open(null, link.pathname)).status, 404);
  assert.equal((await open(rival, link.pathname)).status, 404);
  assert.equal((await open(tenant, link.pathname)).status, 200);
  assert.equal((await open(null, `/x${link.search}`, "t-own", "ticket")).status, 404, "a signature fits one photo only");
  const late = new URL(link);
  late.searchParams.set("e", String(Number(late.searchParams.get("e")) + 1000));
  assert.equal((await open(null, late.pathname + late.search)).status, 404, "the expiry cannot be edited");
  assert.equal((await open(tenant, "/x", "sr-0", "proof")).status, 404, "payment proofs are not for residents");
  assert.equal((await open(owner, "/x", "sr-0", "proof")).status, 200);
});

console.log("\n# Platform");
await check("the demo reset can never wipe a live database", async () => {
  const res = await post(founder, "reset_demo", {});
  assert.equal(res.status, 403);
  assert.ok((await sql`select 1 from syndic_buildings where id in ('A', 'B')`).length === 2);
});
await check("an expired building refuses writes with 402", async () => {
  await sql`update syndic_buildings set trial_ends_at = now() - interval '1 day' where id = 'B'`;
  assert.equal((await post(rival, "record_payment", { payment: payment({ id: "pay-late", buildingId: "B", apartmentId: "B-apt2", receiptNumber: "REC-2026-0002" }) })).status, 402);
  assert.equal((await post(rival, "submit_subscription_request", { request: { id: "sr-b", buildingId: "B", plan: "annual", channel: "virement", referenceCode: "SYN-B", proofPhotoUrl: null, note: "" } })).status, 200, "paying stays possible");
});
await check("ownership moves completely, and the former syndic becomes assistant", async () => {
  assert.equal((await post(helper, "transfer_ownership", { buildingId: "A", targetMembershipId: "mem-helper" })).status, 403);
  assert.equal((await post(owner, "transfer_ownership", { buildingId: "A", targetMembershipId: "mem-helper" })).status, 200);
  assert.equal((await one(sql`select owner_id from syndic_buildings where id = 'A'`)).owner_id, helper);
  const roles = await sql`select clerk_user_id, role from syndic_memberships where building_id = 'A' and role <> 'tenant' order by role`;
  assert.deepEqual(roles, [{ clerk_user_id: owner, role: "assistant" }, { clerk_user_id: helper, role: "syndic" }]);
  assert.equal((await load(owner)).myRoles.A, "assistant");
});
await check("server errors never reveal database details", async () => {
  const log = console.error;
  console.error = () => {};
  try {
    await db.exec("alter table syndic_expenses rename to syndic_expenses_gone");
    const res = await call(helper, workspace, "GET", { path: "/api/workspace" });
    assert.equal(res.status, 500);
    assert.equal(JSON.stringify(res.body).includes("syndic_expenses"), false);
  } finally {
    console.error = log;
    await db.exec("alter table syndic_expenses_gone rename to syndic_expenses");
  }
});

await finish();
