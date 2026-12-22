import { normalizeBillingCycle } from "./calculations";
import { photoLink } from "./photo-links";
import { readFeeHistory } from "./workspace-input";
import type { Apartment, Expense, Payment, SubscriptionRequest } from "./types";

type Row = Record<string, unknown>;

const iso = (value: unknown) => new Date(String(value)).toISOString();

export function mapApartment(a: Row): Apartment {
  return {
    id: String(a.id),
    buildingId: String(a.building_id),
    unitLabel: String(a.unit_label),
    residentName: String(a.resident_name ?? ""),
    phone: String(a.phone ?? ""),
    monthlyFee: Number(a.monthly_fee),
    feeHistory: readFeeHistory(a.fee_history),
    billingCycle: normalizeBillingCycle(a.billing_cycle),
    active: Boolean(a.active),
    sortOrder: Number(a.sort_order ?? 1),
  };
}

export function mapPayment(p: Row): Payment {
  return {
    id: String(p.id),
    buildingId: String(p.building_id),
    apartmentId: String(p.apartment_id),
    monthKey: String(p.month_key),
    amount: Number(p.amount),
    method: p.method as Payment["method"],
    receiptNumber: String(p.receipt_number),
    note: String(p.note ?? ""),
    paidAt: iso(p.paid_at),
  };
}

/** Expects `has_photo` instead of the photo itself; see `photoLink`. */
export function mapExpense(e: Row, origin: string): Expense {
  return {
    id: String(e.id),
    buildingId: String(e.building_id),
    category: e.category as Expense["category"],
    amount: Number(e.amount),
    expenseDate: String(e.expense_date),
    description: String(e.description),
    receiptPhotoUrl: e.has_photo ? photoLink(origin, "expense", String(e.id)) : null,
    createdAt: iso(e.created_at),
  };
}

/** Expects `has_photo` instead of the photo itself; see `photoLink`. */
export function mapSubscriptionRequest(s: Row, origin: string): SubscriptionRequest {
  return {
    id: String(s.id),
    buildingId: String(s.building_id),
    buildingName: String(s.building_name),
    referenceCode: String(s.reference_code),
    plan: s.plan as SubscriptionRequest["plan"],
    amountMAD: Number(s.amount_mad),
    channel: s.channel as SubscriptionRequest["channel"],
    proofPhotoUrl: s.has_photo ? photoLink(origin, "proof", String(s.id)) : null,
    note: String(s.note ?? ""),
    status: s.status as SubscriptionRequest["status"],
    createdAt: iso(s.created_at),
  };
}
