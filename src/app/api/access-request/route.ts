import { NextResponse } from "next/server";
import {
  getAuthenticatedClerkIdentity,
  isClerkServerConfigured,
  mapAccessGrantRow,
  normalizeAccessGrantStatus,
} from "@/lib/auth-server";
import { TRIAL_DAYS } from "@/lib/config";
import { ensureNeonSchema, getSql } from "@/lib/neon";
import { checkRateLimit, getClientIp } from "@/lib/security";

export async function POST(request: Request) {
  const rl = checkRateLimit(`access-request:${getClientIp(request)}`, 8, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "rate_limited" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }
  const clerkActive = isClerkServerConfigured();
  const identity = clerkActive ? await getAuthenticatedClerkIdentity() : null;

  if (clerkActive && !identity) {
    return NextResponse.json({ ok: false, error: "auth_required" }, { status: 401 });
  }
  if (identity && !identity.primaryEmail) {
    return NextResponse.json({ ok: false, error: "verified_email_required" }, { status: 400 });
  }

  let body: {
    fullName?: unknown;
    buildingName?: unknown;
    city?: unknown;
    requestedBuildings?: unknown;
    unitsEstimate?: unknown;
    phone?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const buildingName = String(body.buildingName ?? "").trim().slice(0, 120);
  if (!buildingName) {
    return NextResponse.json(
      { ok: false, error: "invalid_building_name", message: "Nom de l'immeuble requis" },
      { status: 400 }
    );
  }

  const fullName = String(body.fullName ?? identity?.fullName ?? "").trim().slice(0, 120);
  const city = String(body.city ?? "").trim().slice(0, 80);
  const phone = String(body.phone ?? "").trim().slice(0, 40);
  const requested = body.requestedBuildings ?? 1;
  if (typeof requested !== "number" || !Number.isInteger(requested) || requested < 1 || requested > 50) {
    return NextResponse.json({ok:false,error:"invalid_building_count"},{status:400});
  }
  const unitsEstimate = Math.max(1, Math.min(500, Math.round(Number(body.unitsEstimate) || 12)));
  const email = (identity?.primaryEmail || "local-request@syndicsahl.local").trim().toLowerCase();

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({
      ok: true,
      mode: "local",
      status: "pending",
      grant: null,
    });
  }

  try {
    await ensureNeonSchema();

    const existingRows = await sql`
      select * from syndic_access_grants where lower(email) = ${email} limit 1
    `;
    const existing = existingRows[0];

    if (existing) {
      const existingStatus = normalizeAccessGrantStatus(existing.status);
      if (existingStatus === "approved") {
        return NextResponse.json({
          ok: true,
          status: "approved",
          grant: mapAccessGrantRow(existing as Record<string, unknown>, false),
        });
      }
      if (existingStatus === "revoked") {
        return NextResponse.json(
          {
            ok: false,
            error: "access_revoked",
            message: "Cet accès a été révoqué par l'administrateur.",
          },
          { status: 403 }
        );
      }

      const updated = await sql`
        update syndic_access_grants
        set full_name = ${fullName},
            building_name = ${buildingName},
            city = ${city},
            requested_buildings = ${requested},
            units_estimate = ${unitsEstimate},
            phone = ${phone},
            clerk_user_id = coalesce(clerk_user_id, ${identity?.userId ?? null})
        where id = ${String(existing.id)}
        returning *
      `;
      return NextResponse.json({
        ok: true,
        status: "pending",
        grant: mapAccessGrantRow(updated[0] as Record<string, unknown>, false),
      });
    }

    const id = `grt-${crypto.randomUUID().slice(0, 8)}`;
    const token = crypto.randomUUID();
    const inserted = await sql`
      insert into syndic_access_grants (
        id, email, full_name, building_name, city, requested_buildings, units_estimate, phone,
        status, trial_days, max_buildings, access_token, clerk_user_id
      ) values (
        ${id}, ${email}, ${fullName}, ${buildingName}, ${city}, ${requested}, ${unitsEstimate}, ${phone},
        'pending', ${TRIAL_DAYS}, 1, ${token}, ${identity?.userId ?? null}
      )
      returning *
    `;

    return NextResponse.json({
      ok: true,
      status: "pending",
      grant: mapAccessGrantRow(inserted[0] as Record<string, unknown>, false),
    });
  } catch (error) {
    console.error("[api/access-request POST]", error);
    return NextResponse.json(
      { ok: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
