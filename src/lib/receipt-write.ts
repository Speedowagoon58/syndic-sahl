import type { NeonQueryFunction } from "@neondatabase/serverless";
import { RECEIPT_NUMBER_INDEX } from "./neon";
import type { Payment } from "./types";

const METHODS = new Set(["cash", "virement", "cheque"]);

export function validReceipt(p: Payment | undefined): p is Payment {
  return !!p && [p.id, p.buildingId, p.apartmentId, p.receiptNumber, p.method]
    .every(v => typeof v === "string" && !!v.trim()) && METHODS.has(p.method) &&
    typeof p.monthKey === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(p.monthKey) &&
    typeof p.paidAt === "string" && Number.isFinite(Date.parse(p.paidAt)) &&
    typeof p.note === "string" && Number.isFinite(p.amount) && p.amount > 0 &&
    p.amount < 1e10 && Math.round(p.amount * 100) / 100 === p.amount;
}

/**
 * Saves receipts all together or not at all. A month can be paid in several parts, but once it has a
 * receipt only what is left of its fee can be added, so a double click, a retry or a colleague on
 * another device never charges a month twice. canAddPayment is the same rule for the screens.
 */
export async function insertReceipts(sql: NeonQueryFunction<false, false>, payments: Payment[]) {
  const months = new Set(payments.map(p => `${p.apartmentId} ${p.monthKey}`));
  if (months.size !== payments.length) return "conflict";
  const rows = JSON.stringify(payments.map(p => ({
    id: p.id, building_id: p.buildingId, apartment_id: p.apartmentId,
    month_key: p.monthKey, amount: p.amount, method: p.method,
    receipt_number: p.receiptNumber, note: p.note, paid_at: new Date(p.paidAt).toISOString(),
  })));
  const apartmentIds = Array.from(new Set(payments.map(p => p.apartmentId)));
  let numberTaken = false;
  try {
    // The lock comes first, in its own statement: the next one then sees every payment saved before it.
    const [, inserted] = await sql.transaction([
      sql`select id from syndic_apartments where id = any(${apartmentIds}) order by id for update`,
      sql`
        with requested as (
          select id, building_id, apartment_id, month_key, amount, method, receipt_number, note, paid_at
          from jsonb_populate_recordset(null::syndic_payments, ${rows}::jsonb)
        ), refused as (
          select r.id
          from requested r
          join syndic_apartments a on a.id = r.apartment_id
          join syndic_payments p on p.apartment_id = r.apartment_id and p.month_key = r.month_key
          group by r.id, r.amount, r.month_key, a.monthly_fee, a.fee_history
          having sum(p.amount) + r.amount > coalesce((
            select (past->>'fee')::numeric from jsonb_array_elements(a.fee_history) past
            where past->>'until' >= r.month_key order by past->>'until' limit 1
          ), a.monthly_fee)
        )
        insert into syndic_payments
          (id, building_id, apartment_id, month_key, amount, method, receipt_number, note, paid_at)
        select * from requested
        where not exists (select 1 from refused)
        order by apartment_id, month_key, id
        returning id
      `,
    ]);
    if (inserted.length) return "inserted";
  } catch (error) {
    if ((error as {code?: string})?.code !== "23505") throw error;
    numberTaken = (error as {constraint?: string}).constraint === RECEIPT_NUMBER_INDEX;
  }
  // The same request sent twice is a success, not a conflict.
  const matches = await sql`
    select count(*)::int as matched
    from jsonb_populate_recordset(null::syndic_payments, ${rows}::jsonb) requested
    join syndic_payments stored using
      (id, building_id, apartment_id, month_key, amount, method, receipt_number, note, paid_at)
  `;
  if (Number(matches[0]?.matched) === payments.length) return "replayed";
  return numberTaken ? "number_taken" : "conflict";
}
