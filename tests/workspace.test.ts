import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { listVerifiedEmails } from "../src/lib/auth-helpers";
import {
  computeApartmentArrears,
  getLocalDateKey,
  getMoroccoMonthKey,
  readFee,
  slugifyBuildingName,
} from "../src/lib/calculations";
import { loadClerkLanguage } from "../src/lib/clerk-language";
import { SAMPLE_PORTAL_SLUG } from "../src/lib/config";
import { getSql } from "../src/lib/neon";
import { isValidPhotoSignature, photoLink } from "../src/lib/photo-links";
import { createSeedData } from "../src/lib/seed";
import { isDateKey, isMonthKey, readUnits } from "../src/lib/workspace-input";

describe("fees and dates", () => {
  it("keeps a zero fee and only falls back on empty or invalid values", () => {
    assert.equal(readFee(0, 200), 0);
    assert.equal(readFee("0", 200), 0);
    assert.equal(readFee("249.50", 200), 249.5);
    for (const bad of ["", "  ", "abc", undefined, null, NaN, -5]) assert.equal(readFee(bad, 200), 200);
  });

  it("never shows an exempt lot as owing months", () => {
    const apartment = { ...createSeedData().apartments[0], monthlyFee: 0 };
    assert.deepEqual(computeApartmentArrears(apartment, [], "2026-12", "2026-01"), { unpaidMonths: [], totalOwed: 0, partialMonths: {} });
  });

  it("uses the local calendar day, not the UTC one", () => {
    assert.equal(getLocalDateKey(new Date(2026, 0, 1, 0, 5)), "2026-01-01");
  });

  it("starts a building in the month it is in Morocco", () => {
    assert.match(getMoroccoMonthKey(), /^\d{4}-\d{2}$/);
    assert.equal(getMoroccoMonthKey(new Date("2026-06-30T23:30:00Z")), "2026-07");
    assert.equal(getMoroccoMonthKey(new Date("2026-06-15T12:00:00Z")), "2026-06");
  });
});

describe("workspace input", () => {
  it("accepts only real months and days", () => {
    assert.ok(isMonthKey("2026-12") && !isMonthKey("2026-13") && !isMonthKey("2026-1"));
    assert.ok(isDateKey("2028-02-29") && !isDateKey("2027-02-29") && !isDateKey("2026-12-22T10:00"));
  });

  it("refuses the whole list when one unit is invalid", () => {
    const unit = { id: "a", unitLabel: "Apt 1", monthlyFee: 0 };
    assert.equal(readUnits([unit])?.length, 1);
    assert.equal(readUnits([unit, { id: "b", unitLabel: "Apt 2", monthlyFee: -1 }]), null);
  });
});

describe("photo links", () => {
  const read = (link: string) => new URL(link).searchParams;
  const secret = process.env.CLERK_SECRET_KEY;
  before(() => { process.env.CLERK_SECRET_KEY = "unit-test-secret"; });
  after(() => {
    if (secret === undefined) delete process.env.CLERK_SECRET_KEY;
    else process.env.CLERK_SECRET_KEY = secret;
  });

  it("opens one photo for a limited time only", () => {
    const link = photoLink("https://app.example.test", "expense", "e1");
    assert.ok(isValidPhotoSignature("expense", "e1", read(link)));
    assert.ok(!isValidPhotoSignature("expense", "e2", read(link)));
    assert.ok(!isValidPhotoSignature("proof", "e1", read(link)));
    const old = photoLink("https://app.example.test", "expense", "e1", Date.now() - 48 * 3600 * 1000);
    assert.ok(!isValidPhotoSignature("expense", "e1", read(old)));
  });
});

describe("identity", () => {
  it("lists verified addresses only, the main one first", () => {
    const address = (id: string, emailAddress: string, status: string) => ({ id, emailAddress, verification: { status } });
    assert.deepEqual(
      listVerifiedEmails("2", [
        address("1", "Second@Example.test", "verified"),
        address("2", "main@example.test", "verified"),
        address("3", "other@example.test", "unverified"),
      ]),
      ["main@example.test", "second@example.test"]
    );
  });
});

describe("database access", () => {
  it("stops in production when the sign-in keys are missing, instead of opening every building", () => {
    const saved = { ...process.env };
    try {
      Object.assign(process.env, { NODE_ENV: "production", DATABASE_URL: "postgresql://u:p@db.example.test/x" });
      delete process.env.CLERK_SECRET_KEY;
      assert.throws(() => getSql(), /required in production/);
      delete process.env.DATABASE_URL;
      delete process.env.POSTGRES_URL;
      assert.equal(getSql(), null);
    } finally {
      for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
      Object.assign(process.env, saved);
    }
  });
});

describe("sample portal", () => {
  it("has an address no real building can receive", () => {
    assert.notEqual(slugifyBuildingName(SAMPLE_PORTAL_SLUG, []), SAMPLE_PORTAL_SLUG);
  });
});

describe("sign-in box language", () => {
  it("names the product, never Clerk's internal application name", async () => {
    for (const locale of ["fr", "ar", "en"] as const) {
      assert.doesNotMatch(JSON.stringify(await loadClerkLanguage(locale)), /applicationName/);
    }
    assert.equal((await loadClerkLanguage("en")).signIn?.start?.title, "Sign in to SyndicSahl");
    assert.equal((await loadClerkLanguage("fr")).signIn?.start?.subtitle, "pour continuer vers SyndicSahl");
    assert.equal((await loadClerkLanguage("ar")).signIn?.start?.subtitle, "للمتابعة إلى سانديك ساهل");
  });

  it("fills the package's gaps without losing its other texts", async () => {
    const [fr, ar] = await Promise.all([loadClerkLanguage("fr"), loadClerkLanguage("ar")]);
    assert.equal(fr.signIn?.emailCode?.title, "Vérifiez votre messagerie");
    assert.equal(fr.signIn?.emailCode?.formTitle, "Code de vérification");
    for (const texts of [fr, ar]) {
      assert.ok(texts.formFieldInputPlaceholder__signUpPassword);
      assert.ok(texts.unstable__errors?.too_many_requests);
      assert.ok(texts.unstable__errors?.form_identifier_not_found);
      assert.ok(texts.userButton?.action__signOut);
    }
  });
});
