// Syndic quality-of-life regression test (local mode, no Clerk keys, no network writes).
// Run after `npm run build`:  SIGNUP_DEPS=<path to a package.json beside playwright-core> node tests/syndic-qol-browser.mjs
// Covers: no header overlap / page overflow on 360-390px phones in FR, AR, EN; phone payment cards;
// "Due" vs "Overdue" wording; back-dated payment shown on the receipt; multi-month payments skipping
// months that already have a receipt; expense period/category filters and local-date default.
import {createRequire} from "node:module";
import {createServer} from "node:http";
import assert from "node:assert/strict";
import next from "next";
const {chromium}=createRequire(process.env.SIGNUP_DEPS || new URL("../node_modules/complex-verification/package.json",import.meta.url))("playwright-core");
const app=next({dir:process.cwd(),dev:false});
await app.prepare();
const server=createServer(app.getRequestHandler());
await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
const BASE="http://127.0.0.1:"+server.address().port+"/";
const b = await chromium.launch({ channel: "chrome", headless: true });
const errors = []; let STEP = "init";
const pad = (n) => String(n).padStart(2, "0");
const localKey = (d) => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;

async function fresh(width, locale = "fr") {
  const ctx = await b.newContext({ viewport: { width, height: 844 } });
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  await p.addInitScript(l => { if (!sessionStorage.getItem("i")) { localStorage.setItem("syndicsahl_data_v1:locale", l); sessionStorage.setItem("i","1"); } }, locale);
  p.on("pageerror", e => errors.push(STEP + " " + p.url() + " :: " + e.message.slice(0,30)));
  p.on("console", m => m.type()==="error" && !/google|ERR_|403|Failed to load resource/.test(m.text()) && errors.push(STEP + " " + p.url() + " :: " + m.text().slice(0,40)));
  await p.goto(BASE, { waitUntil: "networkidle" });
  return { ctx, p };
}
async function setupBuilding(p) {
  await p.locator("form").getByRole("button").first().click();          // single building
  let f = p.locator("form input");
  await f.nth(0).fill("Résidence Yasmine"); await f.nth(1).fill("Rabat");
  await p.locator('form button[type="submit"]').click();
  f = p.locator("form input");
  await f.nth(0).fill("12"); await f.nth(1).fill("300");
  await p.locator('form button[type="submit"]').click();
  await p.locator('form button[type="submit"]').click();
  await p.locator('[data-testid="payments-cards"]:visible, table:visible').first().waitFor();
  await p.waitForTimeout(600);
}
async function overflow(p) {
  return p.evaluate(() => {
    const sw = document.documentElement.scrollWidth - innerWidth;
    // RTL overflow escapes to the left and is invisible to scrollWidth, so also check every visible element box.
    const out = [...document.querySelectorAll("body *")].filter(e => {
      if (!e.offsetParent || e.closest(".overflow-x-auto, .overflow-hidden, [data-testid=toast]")) return false;
      const r = e.getBoundingClientRect();
      return r.width > 0 && (r.left < -1 || r.right > innerWidth + 1);
    }).length;
    return Math.max(sw, out);
  });
}
async function headerOverlaps(p) {
  return p.evaluate(() => {
    const items = [...document.querySelectorAll("header button, header a, header select")]
      .filter(e => e.offsetParent && e.getBoundingClientRect().width > 0)
      .map(e => ({ e, r: e.getBoundingClientRect() }));
    const bad = [];
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      if (a.e.contains(b.e) || b.e.contains(a.e)) continue;
      const ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (ox > 1 && oy > 1) bad.push(`${a.e.tagName}:${(a.e.getAttribute("aria-label")||a.e.innerText).slice(0,12)} x ${b.e.tagName}:${(b.e.getAttribute("aria-label")||b.e.innerText).slice(0,12)}`);
    }
    return bad;
  });
}

try {
STEP="phones";
// 1) No horizontal overflow on common phone widths in every language
for (const locale of ["fr", "ar", "en"]) for (const width of [360, 390]) {
  const { ctx, p } = await fresh(width, locale);
  STEP="phones-"+locale+width; await setupBuilding(p);
  const ov = await overflow(p);
  console.log(`overflow ${locale}@${width}: ${ov}px`);
  assert.ok(ov <= 0, `page overflows by ${ov}px at ${width} (${locale})`);
  const overlaps = await headerOverlaps(p);
  assert.deepEqual(overlaps, [], `header controls overlap at ${width} (${locale})`);
  assert.equal(await p.locator('[data-testid="payments-cards"]').isVisible(), true, "cards visible on phone");
  assert.equal(await p.locator("table").first().isVisible(), false, "table hidden on phone");
  // the main action is reachable on screen without sideways scrolling
  const btn = p.locator('[data-testid="payments-cards"] li').first().getByRole("button").first();
  const box = await btn.boundingBox();
  assert.ok(box && box.x >= 0 && box.x + box.width <= width, `action off-screen at ${width} ${locale}`);
  await ctx.close();
}

STEP="frflow";
// 2) FR phone flow: due vs overdue, back-dated payment, batch skipping paid months
{
  const { ctx, p } = await fresh(390, "fr");
  await setupBuilding(p);
  const card = (u) => p.locator('[data-testid="payments-cards"] li', { has: p.getByText(u, { exact: true }) });
  assert.match(await card("Apt 1").innerText(), /À payer/, "current month unpaid reads as due");
  assert.doesNotMatch(await card("Apt 1").innerText(), /En retard/);

  // Back-dated payment for Apt 1 (3 days ago, clamped to this month)
  const now = new Date(); const back = new Date(now); back.setDate(Math.max(1, now.getDate() - 3));
  await card("Apt 1").getByRole("button", { name: "Marquer payé" }).click();
  const dlg = p.locator('[role=dialog]');
  assert.equal(await dlg.locator("#payment-date").inputValue(), localKey(now), "date defaults to today");
  assert.equal(await dlg.locator("#payment-date").getAttribute("max"), localKey(now));
  await dlg.locator("#payment-date").fill(localKey(back));
  await dlg.locator('button[type=submit]').click();
  await dlg.waitFor({ state: "detached" });
  assert.match(await card("Apt 1").innerText(), /Payé/);
  await card("Apt 1").getByRole("link").first().click();
  await p.waitForURL(/\/receipt\//);
  await p.waitForTimeout(800);
  const receiptText = await p.locator("body").innerText();
  const expected = new Intl.DateTimeFormat("fr-MA", { day: "2-digit", month: "short", year: "numeric" }).format(back);
  console.log("receipt date shown:", expected, receiptText.includes(expected));
  assert.ok(receiptText.includes(expected), "receipt shows the chosen payment date");
  await p.goBack(); await p.waitForTimeout(800);

  // Previous month: overdue wording; batch of 3 months skips the already-paid current month
  await p.getByLabel("Previous").click(); await p.waitForTimeout(300);
  assert.match(await card("Apt 2").innerText(), /En retard/, "past month unpaid reads as overdue");
  await card("Apt 1").getByRole("button", { name: "Marquer payé" }).click();
  await dlg.getByRole("button", { name: /3 mois/ }).click();
  const skipped = await dlg.locator('[data-testid="already-paid-months"]').innerText();
  console.log("skipped:", skipped);
  assert.match(skipped, /Déjà payé/);
  assert.match(await dlg.innerText(), /Total à encaisser \(2 mois\)[\s\S]*600 MAD/);
  await dlg.locator('button[type=submit]').click();
  await dlg.waitFor({ state: "detached" });
  assert.match(await card("Apt 1").innerText(), /Payé/);
  await p.getByLabel("Next").click(); await p.getByLabel("Next").click(); await p.waitForTimeout(300);
  assert.match(await card("Apt 1").innerText(), /Payé/, "next month got its receipt");
  // The automatic note lists the two months explicitly instead of a range that spans the skipped month.
  await card("Apt 1").getByRole("link").first().click();
  await p.waitForURL(/\/receipt\//);
  await p.waitForTimeout(600);
  const frMonths = ["Janvier","Février","Mars","Avril","Mai","Juin","Juillet","Août","Septembre","Octobre","Novembre","Décembre"];
  const label = (offset) => { const d = new Date(now.getFullYear(), now.getMonth() + offset, 1); return `${frMonths[d.getMonth()]} ${d.getFullYear()}`; };
  assert.ok((await p.locator("body").innerText()).includes(`2 mois : ${label(-1)}, ${label(1)}`), "note lists non-consecutive months");
  await p.goBack(); await p.waitForTimeout(600);
  await ctx.close();
}

STEP="desktop";
// 3) Desktop: table still used; expenses filters; report arrears sorted
{
  const { ctx, p } = await fresh(1280, "fr");
  await setupBuilding(p);
  assert.equal(await p.locator("table").first().isVisible(), true);
  assert.equal(await p.locator('[data-testid="payments-cards"]').isVisible(), false);
  // Pay Apt 3 for the current month so it owes less than others
  const row = (u) => p.locator("tr", { has: p.getByText(u, { exact: true }) });
  assert.match(await row("Apt 2").innerText(), /À payer/);
  await row("Apt 3").getByRole("button", { name: "Marquer payé" }).click();
  await p.locator('[role=dialog] button[type=submit]').click();
  await p.locator('[role=dialog]').waitFor({ state: "detached" });

  await p.getByRole("button", { name: "Dépenses" }).first().click();
  const dlg = p.locator('[role=dialog]');
  const add = async (cat, amount, date, desc) => {
    await p.getByRole("button", { name: "Nouvelle dépense" }).click();
    await dlg.locator('input[type=number]').fill(String(amount));
    await dlg.locator('input[type=date]').fill(date);
    await dlg.getByRole("button", { name: cat, exact: true }).click();
    await dlg.locator('input[type=text]').fill(desc);
    await dlg.locator('button[type=submit]').click();
    await dlg.waitFor({ state: "detached" });
  };
  const today = new Date();
  await p.getByRole("button", { name: "Nouvelle dépense" }).click();
  assert.equal(await dlg.locator('input[type=date]').inputValue(), localKey(today), "expense date defaults to local today");
  await p.keyboard.press("Escape"); await dlg.waitFor({ state: "detached" });
  const prev = new Date(today.getFullYear(), today.getMonth() - 1, 10);
  await add("Ascenseur", 1200, localKey(prev), "Révision ascenseur");
  await add("Eau & Électricité", 450, localKey(today), "Facture Lydec");
  await add("Ascenseur", 300, localKey(today), "Dépannage ascenseur");
  const ledgerRows = () => p.locator("table tbody tr");
  assert.equal(await ledgerRows().count(), 3, "all-time list by default");
  await p.getByRole("button", { name: /^Ce mois/ }).click();
  assert.equal(await ledgerRows().count(), 2, "this-month filter");
  assert.match(await p.getByTestId("expenses-shown-total").innerText(), /750 MAD/);
  await p.getByLabel("Catégorie").selectOption("ascenseur");
  assert.equal(await ledgerRows().count(), 1, "month + category filter");
  assert.match(await p.getByTestId("expenses-shown-total").innerText(), /300 MAD/);
  await p.getByRole("button", { name: "Tout" }).click();
  assert.equal(await ledgerRows().count(), 2, "category filter across all time");
  assert.match(await p.getByTestId("expenses-shown-total").innerText(), /1.?500 MAD/);
  await p.getByLabel("Catégorie").selectOption("nettoyage");
  assert.match(await p.locator("body").innerText(), /Aucune dépense pour ce filtre/);

  // Report: arrears listed largest debt first. Raise Apt 5's fee so it owes the most.
  await p.getByRole("button", { name: "Réglages" }).first().click();
  const fee5 = p.locator('input[value="Apt 5"]').locator('xpath=ancestor::div[.//input[@type="number"]][1]').locator('input[type=number]');
  await fee5.fill("900"); await fee5.blur(); await p.waitForTimeout(300);
  await p.getByRole("button", { name: "Rapport" }).first().click();
  const owed = p.locator("table", { has: p.getByText("Montant dû") }).last().locator("tbody tr");
  await owed.first().waitFor();
  const firstRow = await owed.first().innerText();
  assert.match(firstRow, /Apt 5/, "largest debt first");
  assert.match(firstRow, /900/);
  const all = await owed.allInnerTexts();
  assert.ok(!all.some(r => /Apt 3\b/.test(r)), "paid lot not listed as owing");
  assert.ok(/Apt 1\b/.test(all[1]), "ties keep lot order");
  await ctx.close();
}
// React #418 hydration warnings also occur on the unmodified baseline; everything else fails the run.
const unexpected = errors.filter(e => !/Minified React error #418/.test(e));
assert.deepEqual(unexpected, [], "unexpected page errors");
console.log("syndic QoL browser checks OK");
} finally {
  await b.close(); server.close(); await app.close();
}
