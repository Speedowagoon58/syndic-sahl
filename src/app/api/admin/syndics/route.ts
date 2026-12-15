import { clerkClient, currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import { getFounderEmails, isClerkServerConfigured, mapAccessGrantRow } from "@/lib/auth-server";
import { isVerifiedDirectoryFounder, getVerifiedDirectoryEmail, getDirectoryBuildingIds, readSyndicDirectoryEdit, readSyndicDirectoryPlanGrant } from "@/lib/syndic-directory";
import { ensureNeonSchema, getSql } from "@/lib/neon";
import { isLifetimeExpiry, LIFETIME_EXPIRES_ISO } from "@/lib/config";

const respond = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function checkFounder() {
  if (!isClerkServerConfigured()) return respond({ error: "auth_unavailable" }, 503);
  const caller = await currentUser();
  if (!caller) return respond({ error: "auth_required" }, 401);
  return isVerifiedDirectoryFounder(caller.emailAddresses, getFounderEmails()) ? null : respond({ error: "founder_only" }, 403);
}

export async function GET(request: Request) {
  try {
    const denied = await checkFounder();
    if (denied) return denied;
    const params = new URL(request.url).searchParams;
    const query = (params.get("q") ?? "").trim().slice(0, 120);
    const rawOffset = Number(params.get("offset") ?? 0);
    const offset = Number.isSafeInteger(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
    const limit = 20;
    const clerk = await clerkClient();
    const { data, totalCount } = await clerk.users.getUserList({
      ...(query ? { query } : {}), limit, offset, orderBy: "-created_at",
    });
    const sql = getSql();
    if (!sql) return respond({ error: "directory_unavailable" }, 503);
    await ensureNeonSchema();
    const ids = data.map((user) => user.id);
    const rows = ids.length
      ? await sql`select id, owner_id from syndic_buildings where owner_id = any(${ids}::text[])`
      : [];
    const users = data.map((user) => ({
      id: user.id,
      fullName: [user.firstName, user.lastName].filter(Boolean).join(" "),
      email: getVerifiedDirectoryEmail(user.primaryEmailAddressId, user.emailAddresses),
      buildingIds: getDirectoryBuildingIds(user.id, rows),
    }));
    return respond({ users, nextOffset: offset + limit < totalCount ? offset + limit : null });
  } catch {
    return respond({ error: "directory_unavailable" }, 503);
  }
}

export async function PATCH(request: Request) {
  try {
    const denied = await checkFounder();
    if (denied) return denied;
    const body = readSyndicDirectoryEdit(await request.json().catch(() => null));
    if (!body) return respond({ error: "invalid_details" }, 400);
    const clerk = await clerkClient();
    const user = await clerk.users.getUser(body.userId);
    const email = getVerifiedDirectoryEmail(user.primaryEmailAddressId, user.emailAddresses);
    if (!email) return respond({ error: "verified_email_required" }, 400);
    const sql = getSql();
    if (!sql) return respond({ error: "directory_unavailable" }, 503);
    await ensureNeonSchema();
    const [row] = await sql`
      update syndic_access_grants
      set full_name = ${body.fullName},
          phone = ${body.phone},
          building_name = ${body.buildingName}
      where id = ${body.grantId} and lower(email) = ${email}
      returning *
    `;
    if (!row) return respond({ error: "grant_not_found" }, 404);
    return respond({ ok: true, grant: mapAccessGrantRow(row, true) });
  } catch {
    return respond({ error: "directory_unavailable" }, 503);
  }
}

export async function POST(request: Request) {
  try {
    const denied = await checkFounder();
    if (denied) return denied;
    const body = readSyndicDirectoryPlanGrant(await request.json().catch(() => null));
    if (!body) return respond({ error: "invalid_plan_grant" }, 400);
    const sql = getSql();
    if (!sql) return respond({ error: "directory_unavailable" }, 503);
    await ensureNeonSchema();
    const [row] = body.action === "grant_lifetime"
      ? await sql`
          update syndic_buildings
          set plan_status = 'active',
              plan_expires_at = greatest(plan_expires_at, ${LIFETIME_EXPIRES_ISO}::timestamptz)
          where id = ${body.buildingId} and owner_id = ${body.userId}
          returning id, plan_expires_at
        `
      : await sql`
          update syndic_buildings
          set plan_status = 'active',
              plan_expires_at = case when plan_status = 'active'
                then greatest(now(), plan_expires_at) else now() end
                + make_interval(months => ${body.months}::int)
          where id = ${body.buildingId} and owner_id = ${body.userId}
            and not coalesce(plan_status = 'active'
              and plan_expires_at >= '2090-01-01T00:00:00Z'::timestamptz, false)
          returning id, plan_expires_at
        `;
    if (!row) {
      if (body.action === "extend_subscription") {
        const [current] = await sql`
          select plan_status, plan_expires_at from syndic_buildings
          where id = ${body.buildingId} and owner_id = ${body.userId}
        `;
        if (current?.plan_status === "active" && isLifetimeExpiry(String(current.plan_expires_at))) {
          return respond({ error: "lifetime_already_active" }, 409);
        }
      }
      return respond({ error: "building_not_owned" }, 404);
    }
    return respond({
      ok: true, buildingId: row.id, planStatus: "active",
      planExpiresAt: new Date(String(row.plan_expires_at)).toISOString(),
    });
  } catch {
    return respond({ error: "lifetime_grant_unavailable" }, 503);
  }
}
