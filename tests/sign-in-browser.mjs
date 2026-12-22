// Opens the real Clerk sign-in and sign-up boxes in French, Arabic and English. Signs nobody in.
// Setup: NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=<public key> npm run build, without CLERK_SECRET_KEY,
//        plus playwright-core in node_modules/complex-verification (or SIGNUP_DEPS=<its package.json>).
// Run:   node tests/sign-in-browser.mjs   (needs internet)
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import next from "next";

const { chromium } = createRequire(
  process.env.SIGNUP_DEPS || new URL("../node_modules/complex-verification/package.json", import.meta.url)
)("playwright-core");
const shots = process.env.SIGNUP_SHOTS || "node_modules/complex-verification/sign-in-shots";
mkdirSync(shots, { recursive: true });

const app = next({ dir: process.cwd(), dev: false });
await app.prepare();
const server = createServer(app.getRequestHandler());
await new Promise((resolve) => server.listen(0, "localhost", resolve));
const origin = "http://localhost:" + server.address().port;
const browser = await chromium.launch({ channel: "chrome", headless: true });

const TEXTS = {
  fr: { "sign-in": ["Se connecter", "pour continuer vers SyndicSahl", "Continuer avec Google", "Adresse e-mail", "Pas encore de compte ?"], "sign-up": ["Créez votre compte", "Continuer avec Google", "Mot de passe"], button: "Continuer", unknown: /compte|identifiant|adresse/i },
  ar: { "sign-in": ["تسجيل الدخول", "للمتابعة إلى سانديك ساهل", "المتابعة باستخدام Google", "البريد الإلكتروني"], "sign-up": ["إنشاء حساب جديد", "المتابعة باستخدام Google", "كلمة المرور"], button: "متابعة", unknown: /[\u0600-\u06FF]{3}/ },
  en: { "sign-in": ["Sign in to SyndicSahl", "Continue with Google", "Email address"], "sign-up": ["Create your account", "Continue with Google", "Password"], button: "Continue", unknown: /account/i },
};

async function open(path, lang, width, dark) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.setDefaultTimeout(20000);
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  await page.addInitScript(([l, d]) => {
    if (sessionStorage.getItem("ready")) return;
    sessionStorage.setItem("ready", "1");
    localStorage.setItem("syndicsahl_data_v1:locale", l);
    if (d) localStorage.setItem("syndicsahl_data_v1", JSON.stringify({ theme: "dark", locale: l }));
  }, [lang, dark]);
  await page.route("**/api/workspace", (r) => r.fulfill({ json: { mode: "auth_required" } }));
  await page.goto(origin + path);
  return page;
}

async function reads(page, texts) {
  const box = page.locator(".cl-rootBox");
  for (const text of texts) await box.getByText(text, { exact: true }).first().waitFor();
  const shown = await box.innerText();
  assert.doesNotMatch(shown, /syndic-sahl-clerk|applicationName/);
  return shown;
}

const cases = [];
for (const lang of ["fr", "ar", "en"]) {
  for (const path of ["sign-in", "sign-up"]) {
    for (const width of [360, 1280]) {
      cases.push(async () => {
        const page = await open("/" + path, lang, width, width === 1280);
        const shown = await reads(page, TEXTS[lang][path]);
        if (lang !== "en") assert.doesNotMatch(shown, /Continue with|Sign in|Sign up|Enter your|Create a|Password|Email address/);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, "page scrolls sideways");
        await page.waitForTimeout(1800); // intro animation
        await page.screenshot({ path: `${shots}/${path}-${lang}-${width}.png`, fullPage: true });
        assert.deepEqual(page.errors, []);
        await page.close();
        return `${path} ${lang} ${width}`;
      });
    }
  }
  cases.push(async () => {
    const page = await open("/sign-in", lang, 390);
    await reads(page, TEXTS[lang]["sign-in"]);
    await page.waitForTimeout(1800);
    await page.locator("input[name=identifier]").fill("nobody@example.com");
    await page.getByRole("button", { name: TEXTS[lang].button, exact: true }).click();
    const error = page.locator(".cl-formFieldErrorText, .cl-alertText").first();
    await error.waitFor();
    const text = await error.innerText();
    assert.match(text, TEXTS[lang].unknown);
    if (lang !== "en") assert.doesNotMatch(text, /Couldn't|account/);
    await page.close();
    return `unknown address, ${lang}: ${text}`;
  });
}
cases.push(async () => {
  const page = await open("/sign-in", "fr", 1280);
  await reads(page, TEXTS.fr["sign-in"]);
  await page.waitForTimeout(1800);
  for (const [label, lang] of [["عربي", "ar"], ["EN", "en"], ["FR", "fr"]]) {
    await page.locator("header").getByRole("button", { name: label }).click();
    await reads(page, TEXTS[lang]["sign-in"]);
  }
  await page.close();
  return "changing language updates the open box";
});
cases.push(async () => {
  const page = await browser.newPage();
  page.setDefaultTimeout(20000);
  const files = [];
  await page.route("**/_next/static/chunks/*.js", async (r) => {
    const res = await r.fetch();
    if ((await res.text()).includes("searchInput:{action__clear")) { files.push(r.request().url()); return r.abort(); }
    return r.fulfill({ response: res });
  });
  await page.route("**/api/workspace", (r) => r.fulfill({ json: { mode: "auth_required" } }));
  await page.goto(origin + "/sign-in");
  await page.locator(".cl-rootBox input[name=identifier]").waitFor();
  assert.ok(files.length > 0, "no language file was blocked");
  await page.close();
  return "sign-in still opens when the language file can't load";
});

let failed = 0;
const queue = cases.map((run, i) => [i, run]);
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let job; (job = queue.shift()); ) {
    try { console.log("ok  ", await job[1]()); } catch (e) { failed++; console.log("FAIL", job[0], e.message.split("\n").slice(0, 6).join(" | ")); }
  }
}));
await browser.close();
server.close();
console.log(failed ? `${failed} failed` : `${cases.length} passed`);
process.exit(failed ? 1 : 0);
