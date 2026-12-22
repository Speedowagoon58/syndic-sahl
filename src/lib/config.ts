/**
 * Centralized configuration for SyndicSahl.
 * Edit this file to customize your brand name, pricing, and Moroccan payout details.
 */

export const APP_NAME = "SyndicSahl";
export const APP_NAME_AR = "سانديك ساهل";
export const APP_TAGLINE_FR = "Gestion transparente de copropriété au Maroc";
export const APP_TAGLINE_AR = "تسيير شفاف ومبسط لاتحاد الملاك بالمغرب";

export const FREE_LOT_LIMIT = 0;
export const TRIAL_DAYS = 90;
export const LIFETIME_TRIAL_DAYS = 36500;
export const LIFETIME_EXPIRES_ISO = "2099-12-31T23:59:59.000Z";

export function isLifetimeExpiry(iso?: string | null): boolean {
  if (!iso) return false;
  const year = new Date(iso).getUTCFullYear();
  return Number.isFinite(year) && year >= 2090;
}

export const PLANS = {
  semi_annual: {
    id: "semi_annual" as const,
    months: 6,
    priceMAD: 700,
    labelFr: "Semestriel (6 mois)",
    labelAr: "نصف سنوي (6 أشهر)",
  },
  annual: {
    id: "annual" as const,
    months: 12,
    priceMAD: 1200,
    labelFr: "Annuel (12 mois)",
    labelAr: "سنوي (12 شهراً)",
  },
};

export const FOUNDER_BANK_NAME = "CIH Bank — Tanger Val Fleuri";
export const FOUNDER_ACCOUNT_HOLDER = "MOHAMMED BOULAHOUAJEB";
export const FOUNDER_RIB = "230 330 2553344211014900 58";
export const FOUNDER_IBAN = "MA64 2303 3025 5334 4211 0149 0058";
export const FOUNDER_BIC = "CIHMMAMC";
export const FOUNDER_CASHPLUS_NAME = "MOHAMMED BOULAHOUAJEB — +212 690-746018";
export const FOUNDER_WHATSAPP = "212690746018";

export const STORAGE_KEY = "syndicsahl_data_v1";

/** Address of the sample resident portal. The "_" keeps it apart from real buildings, whose links only use a-z, 0-9 and "-". */
export const SAMPLE_PORTAL_SLUG = "exemple_residence";
