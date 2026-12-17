import { NextResponse } from "next/server";
import {
  getAuthenticatedClerkIdentity,
  isClerkServerConfigured,
} from "@/lib/auth-server";
import { normalizeJoinCode } from "@/lib/join-code";
import { ensureNeonSchema, getSql } from "@/lib/neon";
import { checkRateLimit, getClientIp } from "@/lib/security";

type Ctx = { params: Promise<{ code: string }> };

function limited(retryAfterSeconds: number) {
  return NextResponse.json(
    { error: "rate_limited" },
    { status: 429, headers: { "Retry-After": String(retryAfterSeconds) } }
  );
}

async function findBuilding(rawCode: string) {
  const code = normalizeJoinCode(rawCode);
  const sql = getSql();
  if (!code || !sql) return { sql, building: null };
  await ensureNeonSchema();
  const rows = await sql`
    select id, name, city from syndic_buildings where join_code = ${code} limit 1
  `;
  return { sql, building: rows[0] ?? null };
}

/** Building name and its unit labels, so the resident can pick their apartment. */
export async function GET(request: Request, context: Ctx) {
  const rl = checkRateLimit(`join-get:${getClientIp(request)}`, 30, 10 * 60 * 1000);
  if (!rl.allowed) return limited(rl.retryAfterSeconds);
  try {
    const { code } = await context.params;
    const { sql, building } = await findBuilding(code);
    if (!sql || !building) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const apartments = await sql`
      select id, unit_label from syndic_apartments
      where building_id = ${String(building.id)} and active = true
      order by sort_order asc, unit_label asc
    `;
    return NextResponse.json({
      buildingName: String(building.name),
      city: String(building.city ?? ""),
      apartments: apartments.map((a) => ({ id: String(a.id), unitLabel: String(a.unit_label) })),
    });
  } catch (error) {
    console.error("[api/join GET]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * Signed-in resident asks to join. Creates a 'pending' tenant membership that
 * grants no access until the syndic or an assistant approves it.
 */
export async function POST(request: Request, context: Ctx) {
  const rl = checkRateLimit(`join-post:${getClientIp(request)}`, 10, 10 * 60 * 1000);
  if (!rl.allowed) return limited(rl.retryAfterSeconds);
  const identity = isClerkServerConfigured() ? await getAuthenticatedClerkIdentity() : null;
  if (!identity) return NextResponse.json({ error: "auth_required" }, { status: 401 });
  if (!identity.primaryEmail) return NextResponse.json({ error: "email_required" }, { status: 400 });

  try {
    const { code } = await context.params;
    const { sql, building } = await findBuilding(code);
    if (!sql || !building) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const buildingId = String(building.id);

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const apartmentId = body.apartmentId ? String(body.apartmentId).trim() : null;
    const displayName = String(body.displayName ?? identity.fullName ?? "").trim().slice(0, 80);
    if (apartmentId) {
      const ok = await sql`
        select 1 from syndic_apartments where id = ${apartmentId} and building_id = ${buildingId} limit 1
      `;
      if (!ok[0]) return NextResponse.json({ error: "invalid_apartment" }, { status: 400 });
    }

    const owner = await sql`select 1 from syndic_buildings where id = ${buildingId} and owner_id = ${identity.userId}`;
    const existing = await sql`
      select id, status from syndic_memberships
      where building_id = ${buildingId}
        and (clerk_user_id = ${identity.userId} or lower(email) = any(${identity.emails}))
      order by case status when 'active' then 1 when 'invited' then 2 when 'pending' then 3 else 4 end
      limit 1
    `;
    const status = owner[0] ? "active" : existing[0] ? String(existing[0].status) : null;
    if (status === "active" || status === "invited") {
      // Already a member, or the syndic already invited this email: no request needed.
      return NextResponse.json({ ok: true, status: "active", buildingId });
    }

    const email = identity.primaryEmail.trim().toLowerCase();
    await sql`
      insert into syndic_memberships (
        id, building_id, email, clerk_user_id, role, apartment_id,
        display_name, invite_token, status, invited_by
      ) values (
        ${`mem-${crypto.randomUUID().slice(0, 8)}`}, ${buildingId}, ${email}, ${identity.userId},
        'tenant', ${apartmentId}, ${displayName}, ${crypto.randomUUID()}, 'pending', null
      )
      on conflict (building_id, email) do update set
        clerk_user_id = excluded.clerk_user_id,
        role = 'tenant',
        apartment_id = excluded.apartment_id,
        display_name = case when excluded.display_name <> '' then excluded.display_name else syndic_memberships.display_name end,
        invite_token = excluded.invite_token,
        status = 'pending',
        created_at = now()
      where syndic_memberships.status in ('pending', 'revoked')
    `;
    return NextResponse.json({ ok: true, status: "pending", buildingName: String(building.name) });
  } catch (error) {
    console.error("[api/join POST]", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
