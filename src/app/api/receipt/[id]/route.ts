import { NextResponse } from "next/server";
import {
  activateMatchingInvites,
  claimUnownedLegacyBuildingsIfNeeded,
  getAuthenticatedClerkIdentity,
  getUserBuildingMembership,
  isClerkServerConfigured,
} from "@/lib/auth-server";
import { getReceiptProgress } from "@/lib/calculations";
import { ensureNeonSchema, getSql } from "@/lib/neon";
import { mapApartment, mapPayment } from "@/lib/workspace-rows";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const clerkActive = isClerkServerConfigured();
  const identity = clerkActive ? await getAuthenticatedClerkIdentity() : null;

  if (clerkActive && !identity) {
    return NextResponse.json({ error: "auth_required" }, { status: 401 });
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ mode: "local" });
  }

  try {
    await ensureNeonSchema();
    const pRows = await sql`
      select * from syndic_payments where id = ${id} limit 1
    `;
    const p = pRows[0];
    if (!p) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    let viewerRole: string = "syndic";
    // A resident whose account isn't linked to an apartment yet can't be told apart from a
    // neighbour, so they see the receipt without the resident's name or the note.
    let showResident = true;
    if (clerkActive && identity) {
      await Promise.all([
        claimUnownedLegacyBuildingsIfNeeded(sql, identity),
        activateMatchingInvites(sql, identity),
      ]);

      const membership = await getUserBuildingMembership(
        sql,
        String(p.building_id),
        identity
      );
      if (
        !membership ||
        (membership.role === "tenant" &&
          membership.apartmentId &&
          membership.apartmentId !== String(p.apartment_id))
      ) {
        return NextResponse.json({ error: "forbidden" }, { status: 403 });
      }
      viewerRole = membership.role;
      showResident = membership.role !== "tenant" || Boolean(membership.apartmentId);
    }

    const [bRows, aRows, monthRows] = await Promise.all([
      sql`select id, name, city, share_slug from syndic_buildings where id = ${String(p.building_id)} limit 1`,
      sql`select * from syndic_apartments where id = ${String(p.apartment_id)} limit 1`,
      sql`select * from syndic_payments where apartment_id = ${String(p.apartment_id)} and month_key = ${String(p.month_key)}`,
    ]);

    const b = bRows[0];
    const a = aRows[0];
    if (!b || !a) {
      return NextResponse.json({ error: "not_found" }, { status: 404 });
    }

    return NextResponse.json({
      mode: "cloud",
      viewerRole,
      month: getReceiptProgress(mapApartment(a), monthRows.map(mapPayment), mapPayment(p)),
      payment: {
        id: String(p.id),
        buildingId: String(p.building_id),
        apartmentId: String(p.apartment_id),
        monthKey: String(p.month_key),
        amount: Number(p.amount),
        method: String(p.method),
        receiptNumber: String(p.receipt_number),
        note: showResident ? String(p.note ?? "") : "",
        paidAt: new Date(String(p.paid_at)).toISOString(),
      },
      building: {
        id: String(b.id),
        name: String(b.name),
        city: String(b.city ?? ""),
        shareSlug: String(b.share_slug ?? ""),
      },
      apartment: {
        id: String(a.id),
        unitLabel: String(a.unit_label),
        residentName: showResident ? String(a.resident_name ?? "") : "",
      },
    });
  } catch (error) {
    console.error("[api/receipt GET]", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
