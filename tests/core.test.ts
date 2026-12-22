import { isVerifiedDirectoryFounder, getVerifiedDirectoryEmail, getDirectoryBuildingIds, readSyndicDirectoryEdit, readSyndicDirectoryLifetime, readSyndicDirectoryPlanGrant } from "../src/lib/syndic-directory";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canAddPayment,
  computeApartmentArrears,
  computeBuildingSummary,
  defaultFeeStart,
  feeForMonth,
  feeHistoryAfterChange,
  formatDateTimeShort,
  formatOwedMonth,
  getMonthBalance,
  getReceiptProgress,
  isMonthSettled,
  listOpenMonths,
  spreadPayment,
  generateReceiptNumber,
  getBillingCycleMonths,
  getPlanAccess,
  listMonthKeysBetween,
  normalizeBillingCycle,
  shiftMonthKey,
  slugifyBuildingName,
} from "../src/lib/calculations";
import {
  buildArrearsCsv,
  buildExpensesCsv,
  buildPaymentsCsv,
  escapeCsvCell,
} from "../src/lib/export-csv";
import {
  buildFounderAccessInviteMessage,
  buildMemberInviteMessage,
  buildReminderMessage,
  buildWhatsAppUrl,
  normalizeMoroccoPhone,
} from "../src/lib/whatsapp";
import { translations } from "../src/lib/i18n";
import { formatJoinCode, JOIN_CODE_ALPHABET, normalizeJoinCode } from "../src/lib/join-code";
import { generateJoinCode } from "../src/lib/join-code-server";
import { joinCopy } from "../src/lib/join-copy";
import { loadAppData, resetDemoAppData, saveLocale } from "../src/lib/storage";
import {
  canIdentityCreateBuilding,
  isFounderIdentity,
  mapAccessGrantRow,
  maskEmailAddress,
  normalizeAccessGrantStatus,
  normalizeMemberRole,
  normalizeMemberStatus,
} from "../src/lib/auth-helpers";
import {
  checkRateLimit,
  isValidRasterImageDataUrl,
  resetRateLimitStore,
  timingSafeStringEqual,
} from "../src/lib/security";
import {
  isLifetimeExpiry,
  LIFETIME_EXPIRES_ISO,
  LIFETIME_TRIAL_DAYS,
} from "../src/lib/config";
import type { Apartment, Building, Expense, Payment } from "../src/lib/types";

const sampleBuilding: Building = {
  id: "bld-test",
  name: "Résidence Test",
  city: "Casablanca",
  defaultMonthlyFee: 250,
  openingBalance: 1000,
  startMonth: "2026-01",
  rib: "230 780 0000000000000000 11",
  shareSlug: "residence-test",
  sharePin: "",
  showNamesPublicly: false,
  planStatus: "trial",
  trialEndsAt: new Date(Date.now() + 10 * 86400 * 1000).toISOString(),
  planExpiresAt: null,
  createdAt: "2026-01-01T00:00:00.000Z",
};

const sampleApartments: Apartment[] = [
  {
    id: "apt-1",
    buildingId: "bld-test",
    unitLabel: "Apt 1",
    residentName: "Karim Benali",
    phone: "0661234567",
    monthlyFee: 250,
    billingCycle: "quarterly",
    active: true,
    sortOrder: 1,
  },
  {
    id: "apt-2",
    buildingId: "bld-test",
    unitLabel: "Apt 2",
    residentName: "Nadia El Fassi",
    phone: "0661987654",
    monthlyFee: 300,
    billingCycle: "annual",
    active: true,
    sortOrder: 2,
  },
  {
    id: "apt-3",
    buildingId: "bld-test",
    unitLabel: "Apt 3",
    residentName: "Vacant",
    phone: "",
    monthlyFee: 200,
    billingCycle: "monthly",
    active: false,
    sortOrder: 3,
  },
];

const samplePayments: Payment[] = [
  {
    id: "pay-1",
    buildingId: "bld-test",
    apartmentId: "apt-1",
    monthKey: "2026-01",
    amount: 250,
    method: "virement",
    receiptNumber: "REC-2026-0001",
    note: "T1",
    paidAt: "2026-01-05T10:30:00.000Z",
  },
  {
    id: "pay-2",
    buildingId: "bld-test",
    apartmentId: "apt-1",
    monthKey: "2026-02",
    amount: 250,
    method: "cash",
    receiptNumber: "REC-2026-0002",
    note: "",
    paidAt: "2026-02-05T10:30:00.000Z",
  },
];

const sampleExpenses: Expense[] = [
  {
    id: "exp-1",
    buildingId: "bld-test",
    category: "eau_electricite",
    amount: 400,
    expenseDate: "2026-03-10",
    description: "Lydec escaliers",
    receiptPhotoUrl: "data:image/jpeg;base64,abc",
    createdAt: "2026-03-10T09:00:00.000Z",
  },
];

describe("calculations", () => {
  it("shifts month keys across year boundaries", () => {
    assert.equal(shiftMonthKey("2026-01", -1), "2025-12");
    assert.equal(shiftMonthKey("2026-12", 1), "2027-01");
    assert.equal(shiftMonthKey("2026-03", 12), "2027-03");
  });

  it("lists month ranges accurately", () => {
    assert.deepEqual(listMonthKeysBetween("2026-01", "2026-03"), [
      "2026-01",
      "2026-02",
      "2026-03",
    ]);
    assert.deepEqual(listMonthKeysBetween("2026-05", "2026-03"), []);
  });

  it("computes arrears and skips inactive lots", () => {
    const arr1 = computeApartmentArrears(
      sampleApartments[0],
      samplePayments,
      "2026-03",
      "2026-01"
    );
    assert.deepEqual(arr1.unpaidMonths, ["2026-03"]);
    assert.equal(arr1.totalOwed, 250);

    const arr3 = computeApartmentArrears(
      sampleApartments[2],
      samplePayments,
      "2026-03",
      "2026-01"
    );
    assert.deepEqual(arr3.unpaidMonths, []);
    assert.equal(arr3.totalOwed, 0);
  });

  it("computes building summary treasury, collection, and arrears", () => {
    const summary = computeBuildingSummary(
      sampleBuilding,
      sampleApartments,
      samplePayments,
      sampleExpenses,
      "2026-03"
    );
    assert.equal(summary.totalCollectedAllTime, 500);
    assert.equal(summary.totalExpensesAllTime, 400);
    assert.equal(summary.currentBalance, 1100);
    assert.equal(summary.monthExpected, 550);
    assert.equal(summary.paidCount, 0);
    assert.equal(summary.totalActiveUnits, 2);
    assert.equal(summary.totalArrears, 250 + 900);
  });

  it("counts what was really paid when a month is paid in parts", () => {
    const apt = sampleApartments[0];
    const pay = (id: string, monthKey: string, amount: number, day = "05") =>
      ({ ...samplePayments[0], id, monthKey, amount, receiptNumber: id, paidAt: `${monthKey}-${day}T10:00:00.000Z` });
    const parts = [pay("r2", "2026-03", 50.1, "20"), pay("r1", "2026-03", 100, "05")];
    const all = [...samplePayments, ...parts];

    const march = getMonthBalance(apt, all, "2026-03");
    assert.deepEqual([march.due, march.paid, march.remaining], [250, 150.1, 99.9]);
    assert.deepEqual(march.payments.map((p) => p.id), ["r1", "r2"]);
    assert.equal(isMonthSettled(march), false);
    assert.equal(canAddPayment(march, 99.9), true);
    assert.equal(canAddPayment(march, 99.91), false);

    const arrears = computeApartmentArrears(apt, all, "2026-03", "2026-01");
    assert.deepEqual(arrears, { unpaidMonths: ["2026-03"], totalOwed: 99.9, partialMonths: { "2026-03": 99.9 } });
    assert.match(formatOwedMonth("2026-03", arrears.partialMonths, "fr"), /\(reste 99,90 MAD\)$/);
    assert.equal(formatOwedMonth("2026-02", arrears.partialMonths, "fr").includes("("), false);

    const summary = computeBuildingSummary(sampleBuilding, sampleApartments, all, sampleExpenses, "2026-03");
    assert.equal(summary.paidCount, 0);
    assert.equal(summary.monthCollected, 150.1);
    assert.equal(summary.totalArrears, 99.9 + 900);

    assert.deepEqual(getReceiptProgress(apt, all, parts[1]), { due: 250, paidToDate: 100, remaining: 150 });
    assert.deepEqual(getReceiptProgress(apt, all, parts[0]), { due: 250, paidToDate: 150.1, remaining: 99.9 });

    const settled = [...all, pay("r3", "2026-03", 99.9, "25")];
    assert.equal(isMonthSettled(getMonthBalance(apt, settled, "2026-03")), true);
    assert.equal(computeApartmentArrears(apt, settled, "2026-03", "2026-01").totalOwed, 0);

    const open = listOpenMonths(apt, all, "2026-01", 3);
    assert.deepEqual(open.map((m) => m.monthKey), ["2026-03", "2026-04", "2026-05"]);
    assert.deepEqual(spreadPayment(400, open), {
      parts: [
        { monthKey: "2026-03", amount: 99.9 },
        { monthKey: "2026-04", amount: 250 },
        { monthKey: "2026-05", amount: 50.1 },
      ],
      excess: 0,
    });
    assert.equal(spreadPayment(700, open).excess, 100.1);
  });

  it("keeps past months at the fee that applied then", () => {
    const start = "2026-01";
    const base = { ...sampleApartments[0], monthlyFee: 250 };
    const raised = { ...base, monthlyFee: 300, feeHistory: feeHistoryAfterChange(base, 300, "2026-03", start) };
    assert.deepEqual(raised.feeHistory, [{ until: "2026-02", fee: 250 }]);
    assert.deepEqual(["2025-12", "2026-02", "2026-03", "2027-01"].map((m) => feeForMonth(raised, m)), [250, 250, 300, 300]);
    assert.equal(computeApartmentArrears(raised, [], "2026-04", start).totalOwed, 250 * 2 + 300 * 2);

    assert.deepEqual(feeHistoryAfterChange(raised, 350, "2026-05", start), [{ until: "2026-02", fee: 250 }, { until: "2026-04", fee: 300 }]);
    assert.deepEqual(feeHistoryAfterChange(raised, 350, "2026-02", start), [{ until: "2026-01", fee: 250 }], "a later change replaces what it covers");
    assert.deepEqual(feeHistoryAfterChange(raised, 350, start, start), [], "correcting from the start leaves no history");
    assert.deepEqual(feeHistoryAfterChange(raised, 250, "2026-03", start), [], "undoing the change leaves no history");

    assert.equal(defaultFeeStart(null, "2026-05"), "2026-05");
    assert.equal(defaultFeeStart("2026-03", "2026-05"), "2026-05");
    assert.equal(defaultFeeStart("2026-12", "2026-05"), "2027-01");

    const free = { ...base, monthlyFee: 0, feeHistory: feeHistoryAfterChange(base, 0, "2026-03", start) };
    assert.deepEqual(computeApartmentArrears(free, [], "2026-04", start).unpaidMonths, ["2026-01", "2026-02"]);
  });

  it("enforces strict trial, active, and expired plan access without free-tier bypass", () => {
    const now = Date.UTC(2026, 5, 1);
    const eightLotExpired = getPlanAccess(
      {
        ...sampleBuilding,
        planStatus: "trial",
        trialEndsAt: new Date(now - 86400 * 1000).toISOString(),
      },
      8,
      now
    );
    assert.equal(eightLotExpired.mode, "expired");
    assert.equal(eightLotExpired.isReadOnly, true);

    assert.equal(
      getPlanAccess(
        {
          ...sampleBuilding,
          trialEndsAt: new Date(now + 5 * 86400 * 1000).toISOString(),
        },
        12,
        now
      ).mode,
      "trial"
    );
    assert.equal(
      getPlanAccess(
        {
          ...sampleBuilding,
          planStatus: "active",
          planExpiresAt: new Date(now + 30 * 86400 * 1000).toISOString(),
        },
        12,
        now
      ).mode,
      "active"
    );
    const expiredPaid = getPlanAccess(
      {
        ...sampleBuilding,
        planStatus: "active",
        planExpiresAt: new Date(now - 86400 * 1000).toISOString(),
        trialEndsAt: new Date(now - 2 * 86400 * 1000).toISOString(),
      },
      8,
      now
    );
    assert.equal(expiredPaid.mode, "expired");
    assert.equal(expiredPaid.isReadOnly, true);

    const expired = getPlanAccess(
      {
        ...sampleBuilding,
        planStatus: "trial",
        trialEndsAt: new Date(now - 86400 * 1000).toISOString(),
      },
      12,
      now
    );
    assert.equal(expired.mode, "expired");
    assert.equal(expired.isReadOnly, true);
  });

  it("generates monotonic receipt numbers and unique slugs", () => {
    assert.equal(
      generateReceiptNumber(samplePayments, "2026-03"),
      "REC-2026-0003"
    );
    assert.equal(
      slugifyBuildingName("Résidence Été", ["residence-ete"]),
      "residence-ete-2"
    );
  });

  it("normalizes quarterly/annual billing cycles in FR, EN, AR, and numeric tokens", () => {
    assert.equal(normalizeBillingCycle("trimestriel"), "quarterly");
    assert.equal(normalizeBillingCycle("3"), "quarterly");
    assert.equal(normalizeBillingCycle("ربع سنوي"), "quarterly");
    assert.equal(normalizeBillingCycle("annuel"), "annual");
    assert.equal(normalizeBillingCycle("yearly"), "annual");
    assert.equal(normalizeBillingCycle("سنوي"), "annual");
    assert.equal(normalizeBillingCycle("other"), "monthly");
    assert.equal(getBillingCycleMonths("monthly"), 1);
    assert.equal(getBillingCycleMonths("quarterly"), 3);
    assert.equal(getBillingCycleMonths("annual"), 12);
    assert.ok(formatDateTimeShort("2026-03-10T09:15:00.000Z", "fr").includes(":"));
  });
});

describe("export-csv", () => {
  it("escapes quotes and neutralizes CSV formula injection", () => {
    assert.equal(escapeCsvCell("=CMD()"), `"'=CMD()"`);
    assert.equal(escapeCsvCell("+1+1"), `"'+1+1"`);
    assert.equal(escapeCsvCell("-2+3"), `"'-2+3"`);
    assert.equal(escapeCsvCell(`@SUM("a")`), `"'@SUM(""a"")"`);
    assert.equal(escapeCsvCell(1250), "1250");
  });

  it("builds localized BOM + semicolon CSV files for payments, arrears, and expenses", () => {
    const payCsvFr = buildPaymentsCsv(sampleApartments, samplePayments, "fr");
    assert.ok(payCsvFr.startsWith("\uFEFF"));
    assert.ok(payCsvFr.includes("Virement bancaire"));
    assert.ok(payCsvFr.includes("REC-2026-0001"));

    const arrCsvAr = buildArrearsCsv(
      sampleBuilding,
      sampleApartments,
      samplePayments,
      "2026-03",
      "ar"
    );
    assert.ok(arrCsvAr.includes("ربع سنوي"));
    assert.ok(arrCsvAr.includes("سنوي"));

    const expCsvAr = buildExpensesCsv(sampleExpenses, "ar");
    assert.ok(expCsvAr.includes("الماء والكهرباء"));
    assert.ok(expCsvAr.includes("نعم"));
  });
});

describe("whatsapp", () => {
  it("normalizes Moroccan mobile numbers to 212 E.164 digits", () => {
    assert.equal(normalizeMoroccoPhone("06 61-23-45-67"), "212661234567");
    assert.equal(normalizeMoroccoPhone("+212661234567"), "212661234567");
    assert.equal(normalizeMoroccoPhone("00212700112233"), "212700112233");
    assert.ok(
      buildWhatsAppUrl("0661234567", "Salam").startsWith(
        "https://wa.me/212661234567?text="
      )
    );
  });

  it("includes quarterly/annual formula details and invite metadata", () => {
    const reminderFr = buildReminderMessage({
      lang: "fr",
      buildingName: "Résidence Atlas",
      unitLabel: "Apt 1",
      residentName: "Karim",
      unpaidMonths: ["2026-03"],
      totalOwed: 250,
      rib: "230 780",
      portalUrl: "https://example.com/r/atlas",
      billingCycle: "quarterly",
      monthlyFee: 250,
    });
    assert.ok(reminderFr.includes("Trimestriel"));

    const inviteAr = buildMemberInviteMessage({
      lang: "ar",
      buildingName: "إقامة أطلس",
      role: "assistant",
      inviteUrl: "https://example.com/invite/abc",
      recipientEmail: "helper@gmail.com",
    });
    assert.ok(inviteAr.includes("مساعد السانديك"));
    assert.ok(inviteAr.includes("helper@gmail.com"));
  });
});

describe("i18n parity", () => {
  it("keeps French, Arabic and English keys symmetrical with non-empty strings", () => {
    function walkCompare(a: unknown, b: unknown, keyPath: string) {
      if (typeof a === "string") {
        assert.equal(typeof b, "string", `Expected string at ${keyPath}`);
        assert.ok(a.trim().length > 0, `Empty fr string at ${keyPath}`);
        assert.ok((b as string).trim().length > 0, `Empty ar string at ${keyPath}`);
        return;
      }
      if (Array.isArray(a)) {
        assert.ok(Array.isArray(b), `Expected array at ${keyPath}`);
        assert.equal(a.length, (b as unknown[]).length, `Length mismatch at ${keyPath}`);
        a.forEach((item, idx) =>
          walkCompare(item, (b as unknown[])[idx], `${keyPath}[${idx}]`)
        );
        return;
      }
      assert.ok(a && typeof a === "object" && b && typeof b === "object");
      const aKeys = Object.keys(a as Record<string, unknown>).sort();
      const bKeys = Object.keys(b as Record<string, unknown>).sort();
      assert.deepEqual(aKeys, bKeys, `Key mismatch at ${keyPath}`);
      for (const k of aKeys) {
        walkCompare(
          (a as Record<string, unknown>)[k],
          (b as Record<string, unknown>)[k],
          keyPath ? `${keyPath}.${k}` : k
        );
      }
    }
    walkCompare(translations.fr, translations.ar, "");
    walkCompare(translations.fr, translations.en, "");
  });
});

describe("auth helpers", () => {
  it("masks emails, normalizes roles/status, and honors ADMIN_EMAIL", () => {
    assert.equal(maskEmailAddress("mohammed@gmail.com"), "mo***@gmail.com");
    assert.equal(normalizeMemberRole("SYNDIC"), "syndic");
    assert.equal(normalizeMemberRole("assistant"), "assistant");
    assert.equal(normalizeMemberRole("unknown"), "tenant");
    assert.equal(normalizeMemberStatus("active"), "active");
    assert.equal(normalizeMemberStatus("REVOKED"), "revoked");
    assert.equal(normalizeMemberStatus("other"), "invited");

    const prevAdmin = process.env.ADMIN_EMAIL;
    process.env.ADMIN_EMAIL = "founder@example.com, cofounder@example.com";
    try {
      assert.equal(
        isFounderIdentity({
          userId: "u1",
          emails: ["cofounder@example.com"],
          primaryEmail: "cofounder@example.com",
          fullName: "Co",
        }),
        true
      );
      assert.equal(
        isFounderIdentity({
          userId: "u2",
          emails: ["resident@example.com"],
          primaryEmail: "resident@example.com",
          fullName: "Res",
        }),
        false
      );
      assert.equal(isFounderIdentity(null), false);
    } finally {
      if (prevAdmin === undefined) delete process.env.ADMIN_EMAIL;
      else process.env.ADMIN_EMAIL = prevAdmin;
    }
  });

  it("normalizes and maps platform access grants and creation permissions", () => {
    assert.equal(normalizeAccessGrantStatus("approved"), "approved");
    assert.equal(normalizeAccessGrantStatus("REVOKED"), "revoked");
    assert.equal(normalizeAccessGrantStatus("unknown"), "pending");

    const grant = mapAccessGrantRow({
      id: "grant-1",
      email: "Syndic@Example.com",
      full_name: "Karim Bennani",
      building_name: "Résidence Atlas",
      phone: "0661223344",
      status: "approved",
      trial_days: 30,
      max_buildings: 2,
      token: "tok-123",
      note: "Pilote",
      granted_by: "founder@example.com",
      claimed_by_user_id: null,
      claimed_at: null,
      created_at: "2026-11-01T10:00:00.000Z",
      updated_at: "2026-11-01T10:00:00.000Z",
    });

    assert.equal(grant.email, "syndic@example.com");
    assert.equal(grant.status, "approved");
    assert.equal(grant.trialDays, 30);
    assert.equal(grant.maxBuildings, 2);

    assert.equal(
      canIdentityCreateBuilding({
        isFounder: false,
        grant: null,
        ownedBuildingsCount: 0,
      }),
      false
    );
    assert.equal(
      canIdentityCreateBuilding({
        isFounder: false,
        grant,
        ownedBuildingsCount: 1,
      }),
      true
    );
    assert.equal(
      canIdentityCreateBuilding({
        isFounder: false,
        grant,
        ownedBuildingsCount: 2,
      }),
      false
    );
    assert.equal(
      canIdentityCreateBuilding({
        isFounder: false,
        grant: { ...grant, status: "revoked" },
        ownedBuildingsCount: 0,
      }),
      false
    );
    assert.equal(
      canIdentityCreateBuilding({
        isFounder: true,
        grant: null,
        ownedBuildingsCount: 10,
      }),
      true
    );
  });

  it("builds founder access invite messages in FR, AR, and Darija", () => {
    const fr = buildFounderAccessInviteMessage({
      lang: "fr",
      fullName: "Karim",
      buildingName: "Résidence Atlas",
      trialDays: 30,
      activateUrl: "https://syndic-sahl-one.vercel.app/activate/tok-123",
    });
    assert.ok(fr.includes("30 jours"));
    assert.ok(fr.includes("/activate/tok-123"));

    const ar = buildFounderAccessInviteMessage({
      lang: "ar",
      fullName: "كريم",
      buildingName: "إقامة أطلس",
      trialDays: 30,
      activateUrl: "https://syndic-sahl-one.vercel.app/activate/tok-123",
    });
    assert.ok(ar.includes("30 يوماً"));
    assert.ok(ar.includes("/activate/tok-123"));

    const darija = buildFounderAccessInviteMessage({
      lang: "darija",
      trialDays: 30,
      activateUrl: "https://syndic-sahl-one.vercel.app/activate/tok-123",
    });
    assert.ok(darija.includes("30 youm"));
    assert.ok(darija.includes("/activate/tok-123"));

    const lifetimeFr = buildFounderAccessInviteMessage({
      lang: "fr",
      fullName: "M. Hassan",
      buildingName: "Notre Résidence",
      trialDays: LIFETIME_TRIAL_DAYS,
      activateUrl: "https://syndic-sahl-one.vercel.app/activate/vip-1",
    });
    assert.ok(lifetimeFr.includes("gratuit à vie"));
    assert.equal(isLifetimeExpiry(LIFETIME_EXPIRES_ISO), true);
    assert.equal(isLifetimeExpiry("2027-01-01T00:00:00.000Z"), false);
  });
});

describe("security helpers", () => {
  it("allows valid raster image data URLs and blocks SVG or oversized payloads", () => {
    assert.equal(isValidRasterImageDataUrl(null), true);
    assert.equal(isValidRasterImageDataUrl(""), true);
    assert.equal(
      isValidRasterImageDataUrl("data:image/jpeg;base64,/9j/4AAQSkZJRg=="),
      true
    );
    assert.equal(
      isValidRasterImageDataUrl("data:image/png;base64,iVBORw0KGgo="),
      true
    );
    assert.equal(
      isValidRasterImageDataUrl("data:image/webp;base64,UklGRh4="),
      true
    );
    assert.equal(
      isValidRasterImageDataUrl(
        "data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+"
      ),
      false
    );
    assert.equal(
      isValidRasterImageDataUrl("javascript:alert(1)"),
      false
    );
    assert.equal(
      isValidRasterImageDataUrl("data:image/jpeg;base64,AAAA", 20),
      false
    );
  });

  it("compares PINs and secrets in constant time", () => {
    assert.equal(timingSafeStringEqual("1234", "1234"), true);
    assert.equal(timingSafeStringEqual("1234", "1235"), false);
    assert.equal(timingSafeStringEqual("1234", "12345"), false);
  });

  it("enforces sliding-window rate limits and resets after window expiration", () => {
    resetRateLimitStore();
    const start = 1_700_000_000_000;
    assert.equal(checkRateLimit("pin:ip1", 2, 60_000, start).allowed, true);
    assert.equal(checkRateLimit("pin:ip1", 2, 60_000, start + 1_000).allowed, true);
    const blocked = checkRateLimit("pin:ip1", 2, 60_000, start + 2_000);
    assert.equal(blocked.allowed, false);
    assert.equal(blocked.remaining, 0);
    assert.ok(blocked.retryAfterSeconds >= 58);

    // Different key is unaffected
    assert.equal(checkRateLimit("pin:ip2", 2, 60_000, start + 2_000).allowed, true);

    // Window resets cleanly
    assert.equal(checkRateLimit("pin:ip1", 2, 60_000, start + 61_000).allowed, true);
    resetRateLimitStore();
  });
});

describe("founder syndic directory", () => {
  it("requires a verified founder address and only exposes a verified primary address", () => {
    const verified = { id: "primary", emailAddress: " Founder@Example.com ", verification: { status: "verified" } };
    const unverified = { ...verified, verification: { status: "unverified" } };
    assert.equal(isVerifiedDirectoryFounder([verified], ["founder@example.com"]), true);
    assert.equal(isVerifiedDirectoryFounder([unverified], ["founder@example.com"]), false);
    assert.equal(isVerifiedDirectoryFounder([verified], ["someone-else@example.com"]), false);
    assert.equal(getVerifiedDirectoryEmail("primary", [unverified]), "");
    assert.equal(getVerifiedDirectoryEmail("different", [verified]), "");
    assert.equal(getVerifiedDirectoryEmail("primary", [verified]), "founder@example.com");
  });

  it("matches building ownership by exact Clerk ID and excludes unclaimed buildings", () => {
    assert.deepEqual(getDirectoryBuildingIds("user_1", [
      { owner_id: "user_1", id: "building_1" },
      { owner_id: "user_10", id: "building_2" },
      { owner_id: null, id: "building_3" },
    ]), ["building_1"]);
  });

  it("accepts only bounded contact fields and never forwards login or plan fields", () => {
    assert.equal(readSyndicDirectoryEdit({ grantId: "g1", fullName: "Name" }), null);
    const details = readSyndicDirectoryEdit({
      userId: "user_1", grantId: "g1", fullName: "  Name  ", phone: " ".repeat(4) + "1".repeat(42),
      buildingName: "", email: "other@example.com", status: "approved", trialDays: 9999,
    });
    assert.deepEqual(details, { userId: "user_1", grantId: "g1", fullName: "Name", phone: "1".repeat(40), buildingName: "" });
  });
});

describe("founder directory lifetime grants", () => {
  it("accepts an exact Clerk account/building pair and ignores caller-supplied plan fields", () => {
    assert.deepEqual(readSyndicDirectoryLifetime({
      action: "grant_lifetime", userId: "user_syndic1", buildingId: "building-1", planStatus: "trial",
    }), { userId: "user_syndic1", buildingId: "building-1" });
  });
  it("rejects missing or ambiguous identities and other actions", () => {
    const valid = { action: "grant_lifetime", userId: "user_syndic1", buildingId: "building-1" };
    assert.equal(readSyndicDirectoryLifetime({ ...valid, userId: "" }), null);
    assert.equal(readSyndicDirectoryLifetime({ ...valid, userId: "user_one user_two" }), null);
    assert.equal(readSyndicDirectoryLifetime({ ...valid, buildingId: ["building-1", "building-2"] }), null);
    assert.equal(readSyndicDirectoryLifetime({ ...valid, action: "grant_access" }), null);
  });
});

it("requires the exact account and building and a supported duration for timed grants", () => {
  const grant = { action: "extend_subscription", userId: "user_syndic1", buildingId: "building-1", months: 6 };
  assert.deepEqual(readSyndicDirectoryPlanGrant({ ...grant, planExpiresAt: "2099-12-31" }), grant);
  assert.equal(readSyndicDirectoryPlanGrant({ ...grant, months: 24 }), null);
  assert.equal(readSyndicDirectoryPlanGrant({ ...grant, userId: "" }), null);
});

describe("web language preference", () => {
  it("keeps English across reload, navigation-independent storage and demo reset", () => {
    const values = new Map<string, string>();
    const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
      } },
    });
    try {
      assert.equal(loadAppData().locale, "fr");
      saveLocale("en");
      assert.equal(loadAppData().locale, "en");
      assert.equal(resetDemoAppData().locale, "en");
      saveLocale("ar");
      assert.equal(loadAppData().locale, "ar");
    } finally {
      if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
      else Reflect.deleteProperty(globalThis, "window");
    }
  });
});

import { complexRows } from "../src/lib/complex";

it("groups only matching owned buildings and keeps monthly collections separate from cash", () => {
  const a = { ...sampleBuilding, complexName: "Atlas", ownedByMe: true };
  const b = { ...a, id: "block-b", complexName: " atlas ", openingBalance: 75 };
  const data = {
    buildings: [a, b, { ...a, id: "other", complexName: "Palm" },
      { ...a, id: "guest", ownedByMe: false }],
    apartments: sampleApartments, payments: samplePayments, expenses: sampleExpenses,
  };
  const rows = complexRows(data, a, "2026-03");
  assert.deepEqual(rows.map(r => r.id), [a.id, b.id]);
  assert.deepEqual(rows[0].values.slice(0, 3), [2, 550, 0]);
  assert.equal(rows[0].values[4], 1100);
  assert.deepEqual(rows[1].values, [0, 0, 0, 0, 75, 0]);
  assert.deepEqual(complexRows(data, sampleBuilding, "2026-03"), []);
  assert.deepEqual(complexRows(data, data.buildings[3], "2026-03"), []);
});

import { allocate, cents } from "../src/lib/allocation";

describe("complex expense allocation in centimes", () => {
  it("keeps the same remainder allocation after reordering buildings", () => {
    const parts = ["e","d","c","b","a"].map(id => ({id, weight:24}));
    const result = allocate(cents("100,01"), "units", parts)!;
    assert.deepEqual(result.map(r => r.amount), [2000,2000,2000,2000,2001]);
    assert.deepEqual(allocate(10001, "units", [...parts].reverse()), result.reverse());
    assert.deepEqual(allocate(10001, "equal", parts.map(p=>({...p,weight:1})))?.map(p=>p.amount), [2000,2000,2000,2000,2001]);
  });
  it("handles percentages and ownership shares with exact totals", () => {
    const weights = [{id:"a",weight:1250},{id:"b",weight:8750}];
    assert.deepEqual(allocate(800,"percent",weights)?.map(p=>p.amount),[100,700]);
    assert.deepEqual(allocate(800,"shares",weights)?.map(p=>p.amount),[100,700]);
    assert.equal(allocate(800,"percent",weights.slice(1)),null);
    assert.equal(allocate(800,"shares",[weights[0],weights[0]]),null);
    assert.equal(allocate(1,"shares",weights),null);
    assert.equal(allocate(500,"units",[{id:"a",weight:0}]),null);
    for (const value of ["1.001","-1","1e3","NaN",""]) assert.equal(cents(value),0);
  });
});

describe("join codes", () => {
  it("normalizes what residents type and rejects anything else", () => {
    assert.equal(normalizeJoinCode(" abcd-2345 "), "ABCD2345");
    assert.equal(normalizeJoinCode("ABCD 2345"), "ABCD2345");
    assert.equal(normalizeJoinCode("ABCD234"), null);
    assert.equal(normalizeJoinCode("ABCD2340"), null, "0 is not in the alphabet");
    assert.equal(normalizeJoinCode("ABCDI345"), null, "I is not in the alphabet");
    assert.equal(normalizeJoinCode(null), null);
    assert.equal(formatJoinCode("ABCD2345"), "ABCD-2345");
  });
  it("generates 8 unambiguous characters that round-trip", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateJoinCode();
      assert.equal(code.length, 8);
      for (const ch of code) assert.ok(JOIN_CODE_ALPHABET.includes(ch));
      assert.equal(normalizeJoinCode(formatJoinCode(code).toLowerCase()), code);
    }
  });
  it("has the same join copy keys in every language", () => {
    const keys = (l: keyof typeof joinCopy) => Object.keys(joinCopy[l]).sort().join(",");
    assert.equal(keys("fr"), keys("en"));
    assert.equal(keys("ar"), keys("en"));
  });
});
