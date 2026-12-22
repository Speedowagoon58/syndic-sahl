// Drives the built app in Chrome with a mocked API: photos, receipts, failed saves, founder actions, sample portal.
// Setup: npm run build, plus playwright-core in node_modules/complex-verification (or SIGNUP_DEPS=<its package.json>).
// Run:   node --import ./scripts/ts-loader.mjs tests/review-browser.mjs
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import next from "next";

const { createSeedData } = await import("../src/lib/seed.ts");
const { chromium } = createRequire(
  process.env.SIGNUP_DEPS || new URL("../node_modules/complex-verification/package.json", import.meta.url)
)("playwright-core");
const shots = process.env.SIGNUP_SHOTS || "node_modules/complex-verification/review-shots";
mkdirSync(shots, { recursive: true });

const app = next({ dir: process.cwd(), dev: false });
await app.prepare();
const server = createServer(app.getRequestHandler());
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({ channel: "chrome", headless: true });

const PIXEL = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

/** A signed-in workspace whose server answers are decided by `respond(body)`. */
async function openCloud({ path = "/", lang = "fr", width = 1280, founder = false, respond = () => ({ json: { mode: "neon", ok: true } }) } = {}) {
  const seed = createSeedData();
  const state = {
    ...seed, mode: "neon", isFounder: founder, canCreateBuilding: true, ownedBuildingsCount: 1, accessGrant: null, joinRequests: [],
    myRoles: Object.fromEntries(seed.buildings.map((b) => [b.id, "syndic"])), memberships: [],
  };
  state.expenses = state.expenses.map((e) => ({ ...e, receiptPhotoUrl: e.receiptPhotoUrl ? `${origin}/api/photo/expense/${e.id}?e=1&s=x` : null }));
  const page = await browser.newPage({ viewport: { width, height: 850 } });
  page.setDefaultTimeout(6000);
  const posts = [], errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((l) => localStorage.setItem("syndicsahl_data_v1:locale", l), lang);
  await page.route("**/api/photo/**", (r) => r.fulfill({ contentType: "image/png", body: PIXEL }));
  await page.route("**/api/admin", (r) => r.fulfill({ json: { mode: "neon", buildings: state.buildings, unitCounts: {}, subscriptionRequests: state.subscriptionRequests, accessGrants: [] } }));
  await page.route("**/api/workspace", (r) => {
    if (r.request().method() === "GET") return r.fulfill({ json: state });
    const body = r.request().postDataJSON();
    posts.push(body);
    return r.fulfill(respond(body, state, posts.length));
  });
  await page.goto(origin + path);
  return { page, posts, errors, state };
}
const noOverflow = async (page, label) =>
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), label + " scrolls sideways");

const checks = {
  async "sample portal works in three languages, on phone and desktop, without calling the API"() {
    for (const lang of ["fr", "ar", "en"]) for (const width of [360, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 850 } });
      page.setDefaultTimeout(6000);
      const calls = [], errors = [];
      page.on("request", (r) => r.url().includes("/api/public") && calls.push(r.url()));
      page.on("pageerror", (e) => errors.push(e.message));
      await page.addInitScript((l) => localStorage.setItem("syndicsahl_data_v1:locale", l), lang);
      await page.goto(origin + "/landing");
      const href = await page.locator('main a[href^="/r/"], section a[href^="/r/"]').first().getAttribute("href");
      await page.goto(origin + href);
      await page.getByText("Résidence Atlas").first().waitFor();
      assert.equal(await page.locator("html").getAttribute("dir"), lang === "ar" ? "rtl" : "ltr");
      await page.waitForTimeout(1700); // the intro animation covers the page until then
      await noOverflow(page, `portal ${lang} ${width}`);
      await page.screenshot({ path: `${shots}/portal-${lang}-${width}.png`, fullPage: true });
      assert.deepEqual([calls, errors], [[], []]);
      await page.close();
    }
  },
  async "a portal that can't load offers a retry instead of saying it doesn't exist"() {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    let down = true;
    await page.route("**/api/public/**", (r) => down ? r.fulfill({ status: 500, json: {} }) : r.fulfill({ status: 404, json: { error: "not_found" } }));
    await page.goto(origin + "/r/some-building");
    const retry = page.getByRole("button", { name: "Réessayer" });
    await retry.waitFor();
    down = false;
    await retry.click();
    await page.getByRole("link").first().waitFor();
    assert.equal(await retry.count(), 0);
    await page.close();
  },
  async "a receipt number taken by someone else is replaced, once, without bothering the syndic"() {
    const { page, posts, errors } = await openCloud({
      respond: (body, state, n) => {
        if (n > 1) return { json: { mode: "neon", ok: true } };
        const mine = body.payload.payment;
        state.payments = [...state.payments, { ...mine, id: "pay-colleague", apartmentId: "apt-elsewhere" }];
        return { status: 409, json: { mode: "error", ok: false, error: "receipt_number_taken" } };
      },
    });
    await page.locator("tbody button", { hasText: "Marquer payé" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: /^1 / }).click();
    await dialog.locator('input[type="number"]').fill("50");
    await dialog.getByRole("status").waitFor();
    await dialog.locator('input[type="number"]').fill("250");
    assert.equal(await dialog.getByRole("status").count(), 0);
    await dialog.locator('button[type="submit"]').click();
    await dialog.waitFor({ state: "detached" });
    assert.equal(posts.length, 2);
    const [a, b] = posts.map((p) => p.payload.payment);
    assert.equal(a.id, b.id);
    assert.notEqual(a.receiptNumber, b.receiptNumber);
    await page.getByText(b.receiptNumber).first().waitFor();
    assert.deepEqual(errors, []);
    await page.close();
  },
  async "a cancellation the server refuses comes back on screen"() {
    const { page, posts } = await openCloud({ respond: () => ({ status: 500, json: { error: "Internal server error" } }) });
    page.on("dialog", (d) => d.accept());
    const undo = page.getByRole("button", { name: "Annuler paiement" });
    await undo.first().waitFor();
    const before = await undo.count();
    await undo.first().click();
    await page.getByText("Erreur de synchronisation").waitFor();
    assert.equal(await undo.count(), before);
    assert.equal(posts[0].action, "cancel_payment");
    await page.close();
  },
  async "invoice photos open from their links, and every screen fits a phone"() {
    for (const lang of ["fr", "ar", "en"]) {
      const { page, errors } = await openCloud({ lang, width: 390 });
      const nav = page.locator("nav").last().getByRole("button");
      await nav.first().waitFor();
      const n = await nav.count();
      for (let i = 0; i < n; i += 1) {
        await nav.nth(i).click();
        await page.waitForTimeout(250);
        await page.screenshot({ path: `${shots}/app-${lang}-${i}.png` });
        await noOverflow(page, `tab ${i} ${lang}`);
      }
      await nav.nth(1).click();
      const photo = page.locator('img[src*="/api/photo/expense/"]').first();
      if (await photo.count()) assert.ok(await photo.evaluate((img) => img.decode().then(() => img.naturalWidth > 0)));
      assert.deepEqual(errors, []);
      await page.close();
    }
  },
  async "a connected founder no longer sees the demo reset, and a zero fee stays zero"() {
    const { page, posts } = await openCloud({ founder: true });
    await page.getByRole("button", { name: /Paramètres|Réglages/ }).first().click();
    await page.locator('a[href="/admin"]').last().waitFor();
    assert.equal(await page.getByText("Réinitialiser", { exact: false }).count(), 0);
    const fee = page.locator('input[type="number"]').first();
    await fee.fill("0");
    await fee.locator("xpath=ancestor::form").locator('button[type="submit"]').click();
    await page.waitForTimeout(300);
    const saved = posts.find((p) => p.action === "update_building");
    assert.equal(saved.payload.building.defaultMonthlyFee, 0);
    await page.close();
  },
  async "the backup file contains the photos themselves"() {
    const { page } = await openCloud();
    await page.getByRole("button", { name: /Paramètres|Réglages/ }).first().click();
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Sauvegarde JSON" }).click()]);
    const chunks = [];
    for await (const c of await file.createReadStream()) chunks.push(c);
    const backup = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const photos = backup.expenses.map((e) => e.receiptPhotoUrl).filter(Boolean);
    assert.ok(photos.length > 0 && photos.every((p) => p.startsWith("data:image/png;base64,")));
    assert.equal(backup.missingPhotos, 0);
    await page.close();
  },
  async "founder actions ask first, are sent once and show the server's end date"() {
    const { page, posts, state } = await openCloud({
      path: "/admin", founder: true,
      respond: (body, s) => {
        const b = s.buildings.find((x) => x.id === body.payload.buildingId);
        b.planStatus = body.payload.planStatus;
        b.planExpiresAt = body.payload.planStatus === "active" ? "2029-03-04T00:00:00.000Z" : null;
        return { json: { mode: "neon", ok: true, planExpiresAt: b.planExpiresAt } };
      },
    });
    let asked = 0, accept = false;
    page.on("dialog", (d) => { asked += 1; return accept ? d.accept() : d.dismiss(); });
    await page.getByRole("button", { name: "Expirer" }).first().click();
    assert.deepEqual([asked, posts.length], [1, 0]);
    await page.getByRole("button", { name: "+1 an (1 200 MAD)" }).first().click();
    assert.equal(posts.length, 0);
    await page.getByRole("button", { name: "Confirmer la prolongation" }).dblclick();
    await page.getByText("2029").first().waitFor();
    assert.deepEqual(posts.map((p) => [p.action, p.payload.months]), [["admin_update_building_plan", 12]]);
    assert.equal(state.buildings[0].planStatus, "active");
    accept = true;
    await page.getByRole("button", { name: "Expirer" }).first().click();
    await page.waitForTimeout(300);
    assert.equal(posts.at(-1).payload.planStatus, "expired");
    await page.close();
  },
  async "security headers cover pages, and photos keep their own"() {
    for (const path of ["/", "/landing", "/r/x", "/admin", "/api/workspace"]) {
      const res = await fetch(origin + path);
      assert.match(res.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/, path);
      assert.equal(res.headers.get("x-content-type-options"), "nosniff", path);
    }
    const api = await fetch(origin + "/api/workspace");
    assert.match(api.headers.get("cache-control"), /no-store/);
    const photo = await fetch(origin + "/api/photo/expense/none");
    assert.equal(photo.status, 404);
    assert.equal(photo.headers.get("x-content-type-options"), "nosniff");
    // next.config would override the route's own values if it set these
    assert.equal(photo.headers.get("content-security-policy"), null);
    assert.doesNotMatch(photo.headers.get("cache-control") ?? "", /no-store/);
  },
};

let failed = 0;
const only = process.argv[2];
try {
  for (const [name, fn] of Object.entries(checks)) {
    if (only && !name.includes(only)) continue;
    try { await fn(); console.log("ok   " + name); }
    catch (e) { failed += 1; console.log("FAIL " + name + "\n     " + String(e?.message ?? e).split("\n").slice(0, 12).join("\n     ")); }
  }
} finally {
  await browser.close(); server.close(); await app.close();
}
console.log(failed ? failed + " failed" : "all passed");
process.exit(failed ? 1 : 0);
