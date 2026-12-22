// Drives the built app in Chrome with a mocked API: photos, receipts, failed saves, founder actions, sample portal.
// Setup: npm run build, plus playwright-core in node_modules/complex-verification (or SIGNUP_DEPS=<its package.json>).
// Run:   node --import ./scripts/ts-loader.mjs tests/review-browser.mjs
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import next from "next";

const { createSeedData } = await import("../src/lib/seed.ts");
const { translations } = await import("../src/lib/i18n.ts");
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

/** The box must sit on the screen itself, above the bottom menu, with its button within reach. */
const onScreen = async (page, label) => {
  await page.waitForTimeout(400);
  const box = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]'), panel = dialog.firstElementChild;
    const submit = dialog.querySelector('button[type="submit"]');
    submit.scrollIntoView({ block: "nearest" });
    const o = dialog.getBoundingClientRect(), p = panel.getBoundingClientRect(), s = submit.getBoundingClientRect();
    return {
      overlay: [o.top, o.bottom - innerHeight], panel: p.top >= 0 && p.bottom <= innerHeight,
      submit: submit.contains(document.elementFromPoint(s.left + s.width / 2, s.top + s.height / 2)),
    };
  });
  assert.deepEqual(box, { overlay: [0, 0], panel: true, submit: true }, label + " box is not fully on screen");
};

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
  async "a payment sent again after a lost answer is the same payment, not a second one"() {
    const { page, errors, state } = await openCloud();
    await page.locator("tbody button", { hasText: "Marquer payé" }).first().waitFor();
    let offline = true;
    const sent = [];
    await page.route("**/api/workspace", (r) => {
      const post = r.request().method() === "POST";
      if (post) sent.push(r.request().postDataJSON().payload.payment);
      if (offline) return r.abort();
      return r.fulfill({ json: post ? { mode: "neon", ok: true } : state });
    });
    const dialog = page.getByRole("dialog");
    const pay = async (button) => {
      await page.locator("tbody button", { hasText: button }).first().click();
      await dialog.getByRole("button", { name: /^1 / }).click();
      await dialog.locator('input[type="number"]').fill("50");
      await dialog.locator('button[type="submit"]').click();
    };
    await pay("Marquer payé");
    await page.getByText("Erreur de synchronisation").waitFor();
    offline = false;
    await dialog.locator('button[type="submit"]').click();
    await dialog.waitFor({ state: "detached" });
    assert.equal(sent.length, 2);
    assert.deepEqual(sent[1], sent[0]);
    // The same amount again, on purpose this time, is a payment of its own.
    await pay("Encaisser le reste");
    await dialog.waitFor({ state: "detached" });
    assert.notEqual(sent[2].id, sent[0].id);
    assert.notEqual(sent[2].receiptNumber, sent[0].receiptNumber);
    assert.deepEqual(errors, []);
    await page.close();
  },
  async "a month is paid in parts, in three languages, on phone and desktop"() {
    for (const lang of ["fr", "ar", "en"]) for (const width of [390, 1280]) {
      const { page, posts, errors } = await openCloud({ lang, width });
      const t = translations[lang].payments;
      const dialog = page.getByRole("dialog");
      const amount = dialog.locator('input[type="number"]');
      const save = dialog.locator('button[type="submit"]');

      await page.locator("tbody button", { hasText: t.markPaid }).first().click();
      await onScreen(page, `payment ${lang} ${width}`);
      const fee = Number(await amount.inputValue());
      await amount.fill("100");
      await dialog.getByRole("status").filter({ hasText: t.partialHint.split("{amount}")[1].trim() || t.partialHint.split("{amount}")[0].trim() }).waitFor();
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${shots}/pay-part-${lang}-${width}.png` });
      await save.click();
      await dialog.waitFor({ state: "detached" });
      const first = posts[0].payload.payment;
      assert.deepEqual([posts[0].action, first.amount], ["record_payment", 100]);

      // The row now says what is left, lists the receipt, and offers to collect the rest.
      const row = page.locator("tbody tr", { hasText: first.receiptNumber });
      await row.getByText(t.statusPartial).waitFor();
      await noOverflow(page, `payments ${lang} ${width}`);
      await row.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${shots}/row-part-${lang}-${width}.png` });

      await row.getByRole("button", { name: t.payRest }).click();
      assert.equal(Number(await amount.inputValue()), fee - 100);
      await amount.fill(String(fee + 50));
      assert.equal(await save.isDisabled(), true, "one month can't take more than what is left");
      await dialog.getByRole("button", { name: t.presetTrimestriel }).click();
      assert.equal(await save.isDisabled(), false, "three months can");
      await onScreen(page, `payment ${lang} ${width}`);
      await page.screenshot({ path: `${shots}/pay-spread-${lang}-${width}.png` });
      await save.click();
      await dialog.waitFor({ state: "detached" });
      assert.equal(posts[1].action, "record_payments_batch");
      const parts = posts[1].payload.payments;
      assert.deepEqual(parts.map((p) => p.amount), [fee - 100, 150]);
      assert.ok(parts[0].monthKey === first.monthKey && parts[1].monthKey > first.monthKey);
      assert.notEqual(parts[0].receiptNumber, parts[1].receiptNumber);

      // Paid now, with both receipts still reachable; undoing one reopens only that part.
      await row.getByText(parts[0].receiptNumber).waitFor();
      assert.equal(await row.getByRole("button", { name: t.payRest }).count(), 0);
      page.once("dialog", (d) => { assert.ok(d.message().includes(first.receiptNumber)); d.accept(); });
      await row.getByRole("button", { name: `${t.cancelPayment} ${first.receiptNumber}` }).click();
      const reopened = page.locator("tbody tr", { hasText: parts[0].receiptNumber });
      await reopened.getByText(t.statusPartial).waitFor();
      assert.deepEqual(posts[2], { action: "cancel_payment", payload: { paymentId: first.id } });

      await page.getByRole("button", { name: t.viewMatrix }).click();
      await page.getByText("½").first().waitFor();
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${shots}/grid-part-${lang}-${width}.png` });
      assert.deepEqual(errors, []);
      await page.close();
    }
  },
  async "the expense box also stays on a phone's screen"() {
    const { page } = await openCloud({ width: 390 });
    await page.locator("nav").last().getByRole("button").nth(1).click();
    await page.getByRole("button", { name: translations.fr.expenses.addExpense }).first().click();
    await page.getByRole("dialog").waitFor();
    await onScreen(page, "expense");
    await page.close();
  },
  async "a new fee asks which month it starts from"() {
    for (const lang of ["fr", "ar", "en"]) {
      const { page, posts, errors, state } = await openCloud({ lang, width: lang === "ar" ? 390 : 1280 });
      const t = translations[lang];
      await page.getByRole("button", { name: t.nav.settings }).last().click();
      const box = page.getByLabel(t.settings.customFee + " — ").first();
      await box.waitFor();
      const old = Number(await box.inputValue());
      await box.fill(String(old + 50));
      await page.keyboard.press("Tab");
      await page.getByRole("button", { name: t.settings.feeApply }).waitFor();
      assert.equal(posts.length, 0, "nothing is saved before the month is confirmed");
      const months = page.locator("select", { has: page.locator(`option[value="${state.buildings[0].startMonth}"]`) }).last();
      const from = await months.inputValue();
      await noOverflow(page, "settings " + lang);
      await page.screenshot({ path: `${shots}/fee-${lang}.png` });
      await page.getByRole("button", { name: t.settings.feeApply }).click();
      await page.getByRole("button", { name: t.settings.feeApply }).waitFor({ state: "detached" });
      assert.equal(posts[0].action, "update_apartment");
      assert.equal(posts[0].payload.feeFrom, from);
      assert.equal(posts[0].payload.apartment.monthlyFee, old + 50);
      assert.deepEqual(posts[0].payload.apartment.feeHistory.map((p) => p.fee), [old]);
      assert.equal(Number(await box.inputValue()), old + 50);
      assert.deepEqual(errors, []);
      await page.close();
    }
  },
  async "a resident sees what is left, on the portal and on the receipt"() {
    const seed = createSeedData();
    const building = seed.buildings[0];
    const late = seed.apartments.find((a) => a.buildingId === building.id && !seed.payments.some((p) => p.apartmentId === a.id));
    const monthKey = [...new Set(seed.payments.map((p) => p.monthKey))].sort().at(-1);
    const partial = { ...seed.payments[0], id: "pay-part", apartmentId: late.id, monthKey, amount: 100, receiptNumber: "REC-PART", note: "" };
    const month = { due: late.monthlyFee, paidToDate: 100, remaining: late.monthlyFee - 100 };
    const own = (list) => list.filter((x) => x.buildingId === building.id);
    for (const lang of ["fr", "ar", "en"]) {
      const page = await browser.newPage({ viewport: { width: 390, height: 850 } });
      page.setDefaultTimeout(6000);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.addInitScript((l) => localStorage.setItem("syndicsahl_data_v1:locale", l), lang);
      await page.route("**/api/public/**", (r) => r.fulfill({ json: {
        mode: "neon", building, apartments: own(seed.apartments), payments: [...own(seed.payments), partial], expenses: [],
        announcements: [], tickets: [], viewerRole: "tenant", viewerApartmentId: late.id,
      } }));
      await page.route("**/api/receipt/**", (r) => r.fulfill({ json: {
        mode: "neon", viewerRole: "tenant", month, payment: partial, building,
        apartment: { id: late.id, unitLabel: late.unitLabel, residentName: late.residentName },
      } }));
      const t = translations[lang];
      await page.goto(origin + "/r/" + building.shareSlug);
      await page.getByText(t.payments.stillOwed).waitFor();
      await page.waitForTimeout(1700);
      await noOverflow(page, "portal " + lang);
      await page.screenshot({ path: `${shots}/portal-part-${lang}.png`, fullPage: true });
      await page.goto(origin + "/receipt/pay-part");
      await page.getByText(t.receipt.monthLeft).waitFor();
      await noOverflow(page, "receipt " + lang);
      await page.waitForTimeout(1700);
      await page.screenshot({ path: `${shots}/receipt-part-${lang}.png`, fullPage: true });
      assert.deepEqual(errors, []);
      await page.close();
    }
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
