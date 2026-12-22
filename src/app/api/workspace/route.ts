import { createProperty } from "@/lib/create-property";
import { insertReceipts, validReceipt } from "@/lib/receipt-write";
import { postComplex } from "@/lib/post-complex";
import { NextResponse } from "next/server";
import type { NeonQueryFunction } from "@neondatabase/serverless";
import {
  activateMatchingInvites,
  assertBuildingWritable,
  canIdentityCreateBuilding,
  claimUnownedLegacyBuildingsIfNeeded,
  getAuthenticatedClerkIdentity,
  getIdentityAccessGrant,
  getUserBuildingMembership,
  isClerkServerConfigured,
  isFounderIdentity,
  mapMembershipRow,
  normalizeMemberRole,
  type AuthenticatedClerkIdentity,
} from "@/lib/auth-server";
import { LIFETIME_EXPIRES_ISO, LIFETIME_TRIAL_DAYS, PLANS, TRIAL_DAYS } from "@/lib/config";
import { categories as EXPENSE_CATEGORIES } from "@/lib/allocation";
import {
  defaultFeeStart,
  feeHistoryAfterChange,
  getBuildingReferenceCode,
  getMoroccoMonthKey,
  normalizeBillingCycle,
} from "@/lib/calculations";
import { ensureNeonSchema, getSql, seedNeonDatabase } from "@/lib/neon";
import { ensureJoinCode } from "@/lib/join-code-server";
import { photoLink } from "@/lib/photo-links";
import { isValidRasterImageDataUrl } from "@/lib/security";
import {
  isDateKey,
  isMonthKey,
  isoOrNow,
  readFeeHistory,
  readNumber,
  readText,
  readUnits,
} from "@/lib/workspace-input";
import { mapApartment, mapExpense, mapPayment, mapSubscriptionRequest } from "@/lib/workspace-rows";
import type {
  AnnouncementCategory,
  Apartment,
  AuditLogEntry,
  Building,
  BuildingAnnouncement,
  BuildingMembership,
  Expense,
  MaintenanceTicket,
  MemberRole,
  Payment,
  SubscriptionRequest,
  TicketCategory,
  TicketStatus,
} from "@/lib/types";

const ALLOWED_ACTIONS = new Set([
  "create_property",
  "create_building",
  "update_building",
  "add_apartments",
  "update_apartment",
  "record_payment",
  "record_payments_batch",
  "delete_building",
  "cancel_payment",
  "assign_complex",
  "post_complex",
  "add_expense",
  "delete_expense",
  "submit_subscription_request",
  "update_subscription_request",
  "admin_update_building_plan",
  "reset_demo",
  "invite_member",
  "update_member_role",
  "revoke_member",
  "approve_member",
  "rotate_join_code",
  "transfer_ownership",
  "create_announcement",
  "toggle_announcement_pin",
  "delete_announcement",
  "create_ticket",
  "update_ticket_status",
  "delete_ticket",
]);

const PROTECTED_ADMIN_ACTIONS = new Set([
  "update_subscription_request",
  "admin_update_building_plan",
  "reset_demo",
]);

const ANNOUNCEMENT_CATEGORIES = new Set<AnnouncementCategory>([
  "info",
  "ag",
  "travaux",
  "urgence",
]);

const TICKET_CATEGORIES = new Set<TicketCategory>([
  "plomberie",
  "electricite",
  "ascenseur",
  "nettoyage",
  "securite",
  "autre",
]);

const TICKET_STATUSES = new Set<TicketStatus>([
  "open",
  "in_progress",
  "resolved",
]);

function isPositiveFinite(val: unknown): val is number {
  const n = Number(val);
  return Number.isFinite(n) && n > 0;
}

function isNonNegativeFinite(val: unknown): boolean {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidOptionalImageDataUrl(val: unknown): boolean {
  return isValidRasterImageDataUrl(val, 1_500_000);
}

function badRequest(error: string, message?: string) {
  return NextResponse.json(
    { mode: "error", ok: false, error, message: message ?? error },
    { status: 400 }
  );
}

function forbidden(message = "Insufficient role permissions for this building") {
  return NextResponse.json(
    { mode: "error", ok: false, error: "forbidden", message },
    { status: 403 }
  );
}

function subscriptionExpiredResponse() {
  return NextResponse.json(
    {
      mode: "error",
      ok: false,
      error: "subscription_expired",
      message: "Essai expiré — abonnement requis pour modifier cet immeuble",
    },
    { status: 402 }
  );
}

function mapBuilding(b: Record<string, unknown>): Building {
  return {
    id: String(b.id),
    name: String(b.name),
    city: String(b.city ?? ""),
    defaultMonthlyFee: Number(b.default_monthly_fee),
    openingBalance: Number(b.opening_balance),
    startMonth: String(b.start_month),
    rib: String(b.rib ?? ""),
    shareSlug: String(b.share_slug),
    sharePin: String(b.share_pin ?? ""),
    showNamesPublicly: Boolean(b.show_names_publicly),
    planStatus: b.plan_status as Building["planStatus"],
    trialEndsAt: new Date(String(b.trial_ends_at)).toISOString(),
    planExpiresAt: b.plan_expires_at
      ? new Date(String(b.plan_expires_at)).toISOString()
      : null,
    createdAt: new Date(String(b.created_at)).toISOString(),
  };
}

function mapAnnouncement(row: Record<string, unknown>): BuildingAnnouncement {
  const rawCat = String(row.category ?? "info") as AnnouncementCategory;
  return {
    id: String(row.id),
    buildingId: String(row.building_id),
    title: String(row.title),
    body: String(row.body ?? ""),
    category: ANNOUNCEMENT_CATEGORIES.has(rawCat) ? rawCat : "info",
    pinned: Boolean(row.pinned),
    authorName: String(row.author_name ?? ""),
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

function mapTicket(
  row: Record<string, unknown>,
  origin: string,
  includeEmail = true
): MaintenanceTicket {
  const rawCat = String(row.category ?? "autre") as TicketCategory;
  const rawStatus = String(row.status ?? "open") as TicketStatus;
  return {
    id: String(row.id),
    buildingId: String(row.building_id),
    apartmentId: row.apartment_id ? String(row.apartment_id) : null,
    unitLabel: String(row.unit_label ?? ""),
    reporterName: String(row.reporter_name ?? ""),
    reporterEmail: includeEmail ? String(row.reporter_email ?? "") : "",
    title: String(row.title),
    description: String(row.description ?? ""),
    category: TICKET_CATEGORIES.has(rawCat) ? rawCat : "autre",
    status: TICKET_STATUSES.has(rawStatus) ? rawStatus : "open",
    photoUrl: row.photo_url || row.has_photo ? photoLink(origin, "ticket", String(row.id)) : null,
    adminNote: String(row.admin_note ?? ""),
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

function mapAuditLog(row: Record<string, unknown>): AuditLogEntry {
  return {
    id: String(row.id),
    buildingId: String(row.building_id),
    actorUserId: row.actor_user_id ? String(row.actor_user_id) : null,
    actorName: String(row.actor_name ?? ""),
    actorEmail: String(row.actor_email ?? ""),
    actorRole: normalizeMemberRole(row.actor_role),
    action: String(row.action),
    summary: String(row.summary ?? ""),
    createdAt: new Date(String(row.created_at)).toISOString(),
  };
}

/** Says what changed in a building's settings, so a new RIB or opening balance leaves a trace. */
function describeBuildingChanges(before: Record<string, unknown>, after: {
  name: string;
  city: string;
  defaultMonthlyFee: number;
  openingBalance: number;
  startMonth: string;
  rib: string;
  sharePin: string;
  showNames: boolean;
}): string {
  const changes: string[] = [];
  const note = (label: string, from: unknown, to: unknown) => {
    if (String(from ?? "") !== String(to)) changes.push(`${label} : ${String(from ?? "") || "—"} → ${String(to) || "—"}`);
  };
  note("RIB", before.rib, after.rib);
  note("Solde initial", Number(before.opening_balance), after.openingBalance);
  note("Cotisation", Number(before.default_monthly_fee), after.defaultMonthlyFee);
  note("Mois de départ", before.start_month, after.startMonth);
  note("Nom", before.name, after.name);
  note("Ville", before.city, after.city);
  note("Noms visibles", before.show_names_publicly ? "oui" : "non", after.showNames ? "oui" : "non");
  if (String(before.share_pin ?? "") !== after.sharePin) changes.push("Code PIN modifié");
  return changes.join(" • ") || after.name;
}

async function writeAuditLog(
  sql: NeonQueryFunction<false, false>,
  params: {
    buildingId: string;
    identity: AuthenticatedClerkIdentity | null;
    role: MemberRole;
    action: string;
    summary: string;
  }
): Promise<void> {
  try {
    const id = `aud-${crypto.randomUUID().slice(0, 8)}`;
    await sql`
      insert into syndic_audit_logs (
        id, building_id, actor_user_id, actor_name, actor_email, actor_role, action, summary
      ) values (
        ${id},
        ${params.buildingId},
        ${params.identity?.userId ?? null},
        ${params.identity?.fullName || "Syndic"},
        ${params.identity?.primaryEmail || ""},
        ${params.role},
        ${params.action},
        ${params.summary.slice(0, 280)}
      )
    `;
  } catch {
    // Non-fatal: audit log writes must not interrupt primary operations
  }
}

export async function GET(request: Request) {
  const origin = new URL(request.url).origin;
  const clerkActive = isClerkServerConfigured();
  const identity = clerkActive ? await getAuthenticatedClerkIdentity() : null;

  if (clerkActive && !identity) {
    return NextResponse.json({ mode: "auth_required" });
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ mode: "local" });
  }

  try {
    await ensureNeonSchema();

    if (clerkActive && identity) {
      await Promise.all([
        claimUnownedLegacyBuildingsIfNeeded(sql, identity),
        activateMatchingInvites(sql, identity),
      ]);

      const [emailMatchRows, ownedRows, accessGrant, joinRequestRows] = await Promise.all([
        identity.emails.length > 0
          ? sql`
              select building_id, role, apartment_id from syndic_memberships
              where status not in ('revoked', 'pending')
                and (clerk_user_id = ${identity.userId} or lower(email) = any(${identity.emails}))
            `
          : sql`
              select building_id, role, apartment_id from syndic_memberships
              where status not in ('revoked', 'pending')
                and clerk_user_id = ${identity.userId}
            `,
        sql`select id from syndic_buildings where owner_id = ${identity.userId}`,
        getIdentityAccessGrant(sql, identity),
        // The caller's own join requests that a syndic hasn't approved yet.
        sql`
          select m.id, m.building_id, m.created_at, b.name as building_name, a.unit_label
          from syndic_memberships m
          join syndic_buildings b on b.id = m.building_id
          left join syndic_apartments a on a.id = m.apartment_id
          where m.status = 'pending' and m.clerk_user_id = ${identity.userId}
          order by m.created_at desc
        `,
      ]);

      const myRoles: Record<string, MemberRole> = {};
      const myApartmentIds = new Set<string>();
      for (const m of emailMatchRows) {
        const bId = String(m.building_id);
        if (m.apartment_id) myApartmentIds.add(String(m.apartment_id));
        const role = normalizeMemberRole(m.role);
        const prev = myRoles[bId];
        if (
          !prev ||
          role === "syndic" ||
          (role === "assistant" && prev === "tenant")
        ) {
          myRoles[bId] = role;
        }
      }
      for (const o of ownedRows) {
        myRoles[String(o.id)] = "syndic";
      }

      const isFounder = isFounderIdentity(identity);
      const safeGrant = accessGrant ? { ...accessGrant, accessToken: "" } : null;
      const ownedBuildingsCount = ownedRows.length;
      const canCreateBuilding = canIdentityCreateBuilding({
        isFounder,
        grant: accessGrant,
        ownedBuildingsCount,
      });

      const joinRequests = joinRequestRows.map((r) => ({
        id: String(r.id),
        buildingId: String(r.building_id),
        buildingName: String(r.building_name),
        unitLabel: r.unit_label ? String(r.unit_label) : "",
        createdAt: new Date(String(r.created_at)).toISOString(),
      }));

      const authorizedIds = Object.keys(myRoles);
      if (authorizedIds.length === 0) {
        return NextResponse.json({
          mode: "neon",
          isFounder,
          canCreateBuilding,
          ownedBuildingsCount,
          accessGrant: safeGrant,
          joinRequests,
          user: {
            id: identity.userId,
            email: identity.primaryEmail,
            name: identity.fullName,
          },
          myRoles: {},
          buildings: [],
          apartments: [],
          payments: [],
          expenses: [],
          subscriptionRequests: [],
          memberships: [],
          announcements: [],
          tickets: [],
          auditLogs: [],
        });
      }

      const adminBuildingIds = authorizedIds.filter(
        (id) => myRoles[id] === "syndic" || myRoles[id] === "assistant"
      );

      const [bRows, aRows, pRows, eRows, sRows, mRows, annRows, tktRows, audRows] =
        await Promise.all([
          sql`select * from syndic_buildings where id = any(${authorizedIds}) order by created_at asc`,
          sql`select * from syndic_apartments where building_id = any(${authorizedIds}) order by sort_order asc`,
          sql`select * from syndic_payments where building_id = any(${authorizedIds}) order by paid_at desc`,
          sql`
            select id, building_id, category, amount, expense_date, description, created_at,
                   coalesce(receipt_photo_url, '') <> '' as has_photo
            from syndic_expenses where building_id = any(${authorizedIds})
            order by expense_date desc, created_at desc
          `,
          adminBuildingIds.length > 0
            ? sql`
                select id, building_id, building_name, reference_code, plan, amount_mad, channel, note, status,
                       created_at, coalesce(proof_photo_url, '') <> '' as has_photo
                from syndic_subscription_requests where building_id = any(${adminBuildingIds})
                order by created_at desc
              `
            : Promise.resolve([]),
          sql`select * from syndic_memberships where building_id = any(${authorizedIds}) order by created_at asc`,
          sql`select * from syndic_announcements where building_id = any(${authorizedIds}) order by pinned desc, created_at desc limit 100`,
          sql`
            select id, building_id, apartment_id, unit_label, reporter_name, reporter_email, title, description,
                   category, status, admin_note, created_at, updated_at, coalesce(photo_url, '') <> '' as has_photo
            from syndic_tickets where building_id = any(${authorizedIds})
            order by created_at desc limit 150
          `,
          adminBuildingIds.length > 0
            ? sql`select * from syndic_audit_logs where building_id = any(${adminBuildingIds}) order by created_at desc limit 200`
            : Promise.resolve([]),
        ]);

      const owned = new Set(ownedRows.map(row => String(row.id)));
      const isAdminOf = (id: string) => myRoles[id] === "syndic" || myRoles[id] === "assistant";
      // Give older buildings a join code the first time an admin loads them.
      for (const b of bRows) {
        if (!b.join_code && isAdminOf(String(b.id))) b.join_code = await ensureJoinCode(sql, String(b.id));
      }
      const buildings = bRows.map((b) => ({
        ...mapBuilding(b as Record<string, unknown>),
        ...(isAdminOf(String(b.id)) ? {} : { sharePin: "" }),
        ownedByMe: owned.has(String(b.id)),
        complexName: owned.has(String(b.id)) ? String(b.complex_name ?? "") : undefined,
        joinCode: isAdminOf(String(b.id)) && b.join_code ? String(b.join_code) : undefined,
      }));

      // Residents get their own apartment in full. For the others: no phone, no payment note,
      // and a name only when the syndic chose to show names.
      const namesShown = new Set(
        bRows.filter((b) => b.show_names_publicly).map((b) => String(b.id))
      );
      const seesAll = (buildingId: string, apartmentId: string) =>
        isAdminOf(buildingId) || myApartmentIds.has(apartmentId);

      const apartments: Apartment[] = aRows.map((row) => {
        const a = mapApartment(row);
        return seesAll(a.buildingId, a.id)
          ? a
          : { ...a, phone: "", residentName: namesShown.has(a.buildingId) ? a.residentName : "" };
      });
      const payments: Payment[] = pRows.map((row) => {
        const p = mapPayment(row);
        return seesAll(p.buildingId, p.apartmentId) ? p : { ...p, note: "" };
      });
      const expenses: Expense[] = eRows.map((e) => mapExpense(e, origin));
      const subscriptionRequests: SubscriptionRequest[] = sRows.map((s) =>
        mapSubscriptionRequest(s, origin)
      );

      const memberships: BuildingMembership[] = [];
      for (const raw of mRows) {
        const bId = String(raw.building_id);
        const viewerRole = myRoles[bId];
        if (!viewerRole) continue;
        const rowRole = normalizeMemberRole(raw.role);
        const rowEmail = String(raw.email ?? "").trim().toLowerCase();
        const isSelf =
          raw.clerk_user_id === identity.userId ||
          identity.emails.includes(rowEmail);

        if (viewerRole === "tenant" && !isSelf) continue;

        const allowToken =
          viewerRole === "syndic" ||
          (viewerRole === "assistant" && rowRole === "tenant");
        memberships.push(
          mapMembershipRow(raw as Record<string, unknown>, allowToken)
        );
      }

      const announcements = annRows.map((ann) =>
        mapAnnouncement(ann as Record<string, unknown>)
      );
      const tickets = tktRows.map((row) => {
        const isAdmin = isAdminOf(String(row.building_id));
        const ticket = mapTicket(row as Record<string, unknown>, origin, isAdmin);
        const isOwn = identity.emails.includes(String(row.reporter_email ?? "").trim().toLowerCase());
        return isAdmin || isOwn || namesShown.has(ticket.buildingId)
          ? ticket
          : { ...ticket, reporterName: "" };
      });
      const auditLogs = audRows.map((aud) =>
        mapAuditLog(aud as Record<string, unknown>)
      );

      return NextResponse.json({
        mode: "neon",
        isFounder,
        canCreateBuilding,
        ownedBuildingsCount,
        accessGrant: safeGrant,
        joinRequests,
        user: {
          id: identity.userId,
          email: identity.primaryEmail,
          name: identity.fullName,
        },
        myRoles,
        buildings,
        apartments,
        payments,
        expenses,
        subscriptionRequests,
        memberships,
        announcements,
        tickets,
        auditLogs,
      });
    }

    // Unauthenticated local-dev / test fallback only when Clerk keys are absent
    const [bRows, aRows, pRows, eRows, sRows, annRows, tktRows, audRows] =
      await Promise.all([
        sql`select * from syndic_buildings order by created_at asc`,
        sql`select * from syndic_apartments order by sort_order asc`,
        sql`select * from syndic_payments order by paid_at desc`,
        sql`
          select *, coalesce(receipt_photo_url, '') <> '' as has_photo
          from syndic_expenses order by expense_date desc, created_at desc
        `,
        sql`
          select *, coalesce(proof_photo_url, '') <> '' as has_photo
          from syndic_subscription_requests order by created_at desc
        `,
        sql`select * from syndic_announcements order by pinned desc, created_at desc limit 100`,
        sql`select * from syndic_tickets order by created_at desc limit 150`,
        sql`select * from syndic_audit_logs order by created_at desc limit 200`,
      ]);

    const buildings = bRows.map((b) => ({ ...mapBuilding(b as Record<string, unknown>), complexName: String(b.complex_name ?? "") }));
    const apartments: Apartment[] = aRows.map(mapApartment);
    const payments: Payment[] = pRows.map(mapPayment);
    const expenses: Expense[] = eRows.map((e) => mapExpense(e, origin));
    const subscriptionRequests: SubscriptionRequest[] = sRows.map((s) =>
      mapSubscriptionRequest(s, origin)
    );

    return NextResponse.json({
      mode: "neon",
      isFounder: true,
      canCreateBuilding: true,
      ownedBuildingsCount: buildings.length,
      accessGrant: null,
      myRoles: Object.fromEntries(buildings.map((b) => [b.id, "syndic" as const])),
      buildings,
      apartments,
      payments,
      expenses,
      subscriptionRequests,
      memberships: [],
      announcements: annRows.map((ann) =>
        mapAnnouncement(ann as Record<string, unknown>)
      ),
      tickets: tktRows.map((tkt) =>
        mapTicket(tkt as Record<string, unknown>, origin)
      ),
      auditLogs: audRows.map((aud) =>
        mapAuditLog(aud as Record<string, unknown>)
      ),
    });
  } catch (error) {
    console.error("[api/workspace GET]", error);
    return NextResponse.json(
      {
        mode: "error",
        message: "Internal server error",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  const clerkActive = isClerkServerConfigured();
  const identity = clerkActive ? await getAuthenticatedClerkIdentity() : null;

  if (clerkActive && !identity) {
    return NextResponse.json(
      { mode: "error", ok: false, error: "unauthorized" },
      { status: 401 }
    );
  }

  let body: { action?: unknown; payload?: unknown };
  try {
    body = (await request.json()) as { action?: unknown; payload?: unknown };
  } catch {
    return badRequest("invalid_json", "Invalid JSON request body");
  }

  if (
    !body ||
    typeof body !== "object" ||
    typeof body.action !== "string" ||
    !ALLOWED_ACTIONS.has(body.action)
  ) {
    return badRequest("invalid_action", "Unsupported or missing action");
  }

  const action = body.action;
  const payload =
    body.payload && typeof body.payload === "object"
      ? (body.payload as Record<string, unknown>)
      : {};

  if (PROTECTED_ADMIN_ACTIONS.has(action) && clerkActive && !isFounderIdentity(identity)) {
    return NextResponse.json(
      { mode: "error", ok: false, error: "founder_only", message: "Founder access required" },
      { status: 403 }
    );
  }

  const sql = getSql();
  if (!sql) {
    return NextResponse.json({ mode: "local", ok: true });
  }

  const checkRole = async (
    buildingId: string,
    allowed: MemberRole[]
  ): Promise<MemberRole | null> => {
    if (!clerkActive || !identity) return "syndic";
    const match = await getUserBuildingMembership(sql, buildingId, identity);
    if (!match || !allowed.includes(match.role)) return null;
    return match.role;
  };

  const checkWritable = async (buildingId: string): Promise<boolean> => {
    const res = await assertBuildingWritable(sql, buildingId);
    return res.ok;
  };

  try {
    await ensureNeonSchema();

    if (action === "assign_complex") {
      if (!identity) return forbidden();
      const { buildingId, complexName } = payload;
      if (typeof buildingId !== "string" || typeof complexName !== "string" || complexName.length > 100)
        return badRequest("invalid_complex", "Invalid building or complex");
      if (!(await checkRole(buildingId, ["syndic"]))) return forbidden();
      if (!(await checkWritable(buildingId))) return subscriptionExpiredResponse();
      const changed = await sql`
        update syndic_buildings set complex_name=${complexName.trim()}
        where id=${buildingId} and owner_id=${identity.userId} returning id
      `;
      if (!changed.length) return forbidden();
      await writeAuditLog(sql, { buildingId, identity, role: "syndic", action: "update_building", summary: complexName.trim() });
      return NextResponse.json({ok:true, count:1});
    }
    if (action === "post_complex") {
      if (!identity) return forbidden();
      return await postComplex(sql, identity, checkWritable, payload);
    }
    if (action === "create_property") {
      if (!identity) return forbidden();
      return await createProperty(sql, identity, isFounderIdentity(identity), await getIdentityAccessGrant(sql, identity), payload);
    }
    if (action === "create_building") {
      const b = payload.building as Building | undefined;
      if (b?.complexName !== undefined && (typeof b.complexName !== "string" || b.complexName.length > 100)) {
        return badRequest("invalid_complex", "Invalid complex name");
      }
      if (!b || !b.id?.trim() || !b.name?.trim() || !b.shareSlug?.trim()) {
        return badRequest("invalid_building", "Building id, name and slug are required");
      }

      const isFounder = clerkActive && identity ? isFounderIdentity(identity) : true;
      const accessGrant =
        clerkActive && identity ? await getIdentityAccessGrant(sql, identity) : null;
      if (clerkActive && identity) {
        const ownedCountRows = await sql`
          select count(*)::int as cnt from syndic_buildings where owner_id = ${identity.userId}
        `;
        const ownedBuildingsCount = Number(ownedCountRows[0]?.cnt ?? 0);
        if (
          !canIdentityCreateBuilding({
            isFounder,
            grant: accessGrant,
            ownedBuildingsCount,
          })
        ) {
          return NextResponse.json(
            {
              mode: "error",
              ok: false,
              error: "access_required",
              message: "Accès sur invitation fondateur requis pour créer un immeuble.",
            },
            { status: 403 }
          );
        }
      }

      const userId = identity?.userId ?? null;
      const units = readUnits(payload.apartments ?? []);
      const fee = readNumber(b.defaultMonthlyFee);
      const openingBalance = readNumber(b.openingBalance);
      if (!units || fee === null || fee < 0 || openingBalance === null || !isMonthKey(b.startMonth)) {
        return badRequest("invalid_building", "Valid numbers, start month and apartments are required");
      }
      const baseSlug = readText(b.shareSlug, 120);
      const slugTaken = await sql`
        select id from syndic_buildings where share_slug = ${baseSlug} limit 1
      `;
      const finalSlug =
        slugTaken[0] && String(slugTaken[0].id) !== b.id
          ? `${baseSlug}-${crypto.randomUUID().slice(0, 4)}`
          : baseSlug;

      const rawGrantDays = accessGrant?.trialDays ?? TRIAL_DAYS;
      const isLifetimeGrant = rawGrantDays >= LIFETIME_TRIAL_DAYS;
      const trialDays = Math.max(
        1,
        Math.min(LIFETIME_TRIAL_DAYS, rawGrantDays)
      );
      const serverPlanStatus = isLifetimeGrant ? "active" : "trial";
      const serverTrialEndsAt = isLifetimeGrant
        ? LIFETIME_EXPIRES_ISO
        : new Date(Date.now() + trialDays * 86_400_000).toISOString();
      const serverPlanExpiresAt = isLifetimeGrant ? LIFETIME_EXPIRES_ISO : null;

      // One statement: the owner's membership and the lots only exist if this request created the
      // building. An id that is already taken must never attach the caller to that building.
      const created = await sql`
        with created as (
          insert into syndic_buildings (
            id, owner_id, name, complex_name, city, default_monthly_fee, opening_balance, start_month,
            rib, share_slug, share_pin, show_names_publicly, plan_status,
            trial_ends_at, plan_expires_at, created_at
          ) values (
            ${b.id}, ${userId}, ${readText(b.name, 120)}, ${b.complexName?.trim() ?? ""}, ${readText(b.city, 80)},
            ${fee}, ${openingBalance}, ${b.startMonth},
            ${readText(b.rib, 60)}, ${finalSlug}, ${readText(b.sharePin, 4)}, ${b.showNamesPublicly === true}, ${serverPlanStatus},
            ${serverTrialEndsAt}, ${serverPlanExpiresAt}, ${isoOrNow(b.createdAt)}
          ) on conflict (id) do nothing
          returning id
        ), member as (
          insert into syndic_memberships (
            id, building_id, email, clerk_user_id, role, display_name,
            invite_token, status, invited_by, accepted_at
          )
          select ${`mem-${crypto.randomUUID().slice(0, 8)}`}, id,
            ${identity?.primaryEmail || `${userId}@clerk.local`}, ${userId}, 'syndic',
            ${identity?.fullName ?? ""}, ${crypto.randomUUID()}, 'active', ${userId}, now()
          from created where ${Boolean(identity)}
        ), lots as (
          insert into syndic_apartments (
            id, building_id, unit_label, resident_name, phone, monthly_fee, billing_cycle, active, sort_order
          )
          select u.id, created.id, u.unit_label, u.resident_name, u.phone, u.monthly_fee, u.billing_cycle, u.active, u.sort_order
          from created cross join jsonb_populate_recordset(null::syndic_apartments, ${JSON.stringify(units)}::jsonb) u
          on conflict (id) do nothing
        ), claimed as (
          update syndic_access_grants
          set clerk_user_id = ${userId}, claimed_at = coalesce(claimed_at, now())
          where id = ${identity && accessGrant ? accessGrant.id : null} and exists (select 1 from created)
        )
        select id from created
      `;
      if (!created[0]) {
        return NextResponse.json(
          { mode: "error", ok: false, error: "building_exists", message: "Cet immeuble existe déjà. Actualisez la page." },
          { status: 409 }
        );
      }
      await writeAuditLog(sql, {
        buildingId: b.id,
        identity,
        role: "syndic",
        action: "create_building",
        summary: `${b.name} (${units.length} lots)`,
      });
      return NextResponse.json({
        mode: "neon",
        ok: true,
        shareSlug: finalSlug,
        planStatus: serverPlanStatus,
        trialEndsAt: serverTrialEndsAt,
      });
    } else if (action === "update_building") {
      const b = payload.building as Building | undefined;
      if (b?.complexName !== undefined && (typeof b.complexName !== "string" || b.complexName.length > 100)) {
        return badRequest("invalid_complex", "Invalid complex name");
      }
      if (
        !b ||
        !b.id?.trim() ||
        !b.name?.trim() ||
        !isNonNegativeFinite(b.defaultMonthlyFee) ||
        !Number.isFinite(Number(b.openingBalance)) ||
        !isMonthKey(b.startMonth)
      ) {
        return badRequest("invalid_building", "Valid building id, name and numbers are required");
      }
      const callerRole = await checkRole(b.id, ["syndic", "assistant"]);
      if (!callerRole) {
        return forbidden();
      }
      if (!(await checkWritable(b.id))) {
        return subscriptionExpiredResponse();
      }
      const next = {
        name: readText(b.name, 120),
        city: readText(b.city, 80),
        defaultMonthlyFee: Number(b.defaultMonthlyFee),
        openingBalance: Number(b.openingBalance),
        startMonth: b.startMonth,
        rib: readText(b.rib, 60),
        sharePin: readText(b.sharePin, 4),
        showNames: b.showNamesPublicly === true,
      };
      const before = await sql`
        select name, city, default_monthly_fee, opening_balance, start_month, rib, share_pin, show_names_publicly
        from syndic_buildings where id = ${b.id}
      `;
      await sql`
        update syndic_buildings set
          name = ${next.name},
          complex_name = case when owner_id = ${identity?.userId ?? null} or owner_id is null and ${!identity}
            then coalesce(${b.complexName?.trim() ?? null}, complex_name) else complex_name end,
          city = ${next.city},
          default_monthly_fee = ${next.defaultMonthlyFee},
          opening_balance = ${next.openingBalance},
          start_month = ${next.startMonth},
          rib = ${next.rib},
          share_pin = ${next.sharePin},
          show_names_publicly = ${next.showNames}
        where id = ${b.id}
      `;
      await writeAuditLog(sql, {
        buildingId: b.id,
        identity,
        role: callerRole,
        action: "update_building",
        summary: describeBuildingChanges(before[0] ?? {}, next),
      });
    } else if (action === "admin_update_building_plan") {
      const buildingId = String(payload.buildingId ?? "").trim();
      const planStatus = String(payload.planStatus ?? "").trim();
      const trialEndsAt = isoOrNow(payload.trialEndsAt);
      const planExpiresAt = payload.planExpiresAt ? isoOrNow(payload.planExpiresAt) : null;
      const months = payload.months == null ? null : readNumber(payload.months);
      if (
        !buildingId ||
        !["trial", "active", "expired"].includes(planStatus) ||
        (payload.months != null && months !== 6 && months !== 12) ||
        (planStatus === "active" && !planExpiresAt && !months)
      ) {
        return badRequest("invalid_plan_update", "Valid buildingId and planStatus required");
      }
      // Activating never shortens what the building already has: `months` are added after the
      // paid time that is left, and a fixed end date only applies when it is later.
      const plan = await sql`
        update syndic_buildings set
          plan_status = ${planStatus},
          trial_ends_at = ${trialEndsAt},
          plan_expires_at = case
            when ${planStatus} <> 'active' then ${planExpiresAt}::timestamptz
            when ${months}::int is null then greatest(
              case when plan_status = 'active' then plan_expires_at end, ${planExpiresAt}::timestamptz)
            when plan_status = 'active' and plan_expires_at >= '2090-01-01T00:00:00Z'::timestamptz then plan_expires_at
            else greatest(now(), case when plan_status = 'active' then plan_expires_at end)
              + make_interval(months => ${months}::int)
          end
        where id = ${buildingId}
        returning plan_expires_at
      `;
      return NextResponse.json({
        mode: "neon",
        ok: true,
        planExpiresAt: plan[0]?.plan_expires_at ? isoOrNow(new Date(String(plan[0].plan_expires_at)).toISOString()) : null,
      });
    } else if (action === "delete_building") {
      const buildingId = String(payload.buildingId ?? "").trim();
      if (!buildingId) {
        return badRequest("invalid_building_id", "buildingId is required");
      }
      if (!(await checkRole(buildingId, ["syndic"]))) {
        return forbidden("Only the principal syndic can delete a building");
      }
      await sql`delete from syndic_buildings where id = ${buildingId}`;
    } else if (action === "add_apartments") {
      const requested = Array.isArray(payload.apartments) ? (payload.apartments as Apartment[]) : [];
      const targetBuildingId = String(requested[0]?.buildingId ?? "").trim();
      const units = readUnits(requested);
      if (!targetBuildingId || !units?.length || requested.some((a) => a.buildingId !== targetBuildingId)) {
        return badRequest("invalid_apartment", "Apartments of one building, each with an id, a label and a valid fee, are required");
      }
      const callerRole = await checkRole(targetBuildingId, ["syndic", "assistant"]);
      if (!callerRole) {
        return forbidden();
      }
      if (!(await checkWritable(targetBuildingId))) {
        return subscriptionExpiredResponse();
      }
      await sql`
        insert into syndic_apartments (
          id, building_id, unit_label, resident_name, phone, monthly_fee, billing_cycle, active, sort_order
        )
        select id, ${targetBuildingId}, unit_label, resident_name, phone, monthly_fee, billing_cycle, active, sort_order
        from jsonb_populate_recordset(null::syndic_apartments, ${JSON.stringify(units)}::jsonb)
        on conflict (id) do nothing
      `;
      await writeAuditLog(sql, {
        buildingId: targetBuildingId,
        identity,
        role: callerRole,
        action: "add_apartments",
        summary: `${units.length} lot(s): ${units.slice(0, 3).map((u) => u.unit_label).join(", ")}`,
      });
    } else if (action === "update_apartment") {
      const a = payload.apartment as Apartment | undefined;
      if (
        !a ||
        !a.id?.trim() ||
        !a.unitLabel?.trim() ||
        !isNonNegativeFinite(a.monthlyFee)
      ) {
        return badRequest("invalid_apartment", "Valid apartment id, unitLabel and non-negative monthlyFee are required");
      }
      if (payload.feeFrom != null && !isMonthKey(payload.feeFrom)) {
        return badRequest("invalid_month", "feeFrom must be a month (YYYY-MM)");
      }
      const aRows = await sql`
        select a.building_id, a.monthly_fee, a.fee_history, b.start_month,
               (select max(month_key) from syndic_payments where apartment_id = a.id) as last_paid
        from syndic_apartments a join syndic_buildings b on b.id = a.building_id
        where a.id = ${a.id} limit 1
      `;
      if (!aRows[0]) {
        return badRequest("not_found", "Apartment not found");
      }
      const bId = String(aRows[0].building_id);
      const callerRole = await checkRole(bId, ["syndic", "assistant"]);
      if (!callerRole) {
        return forbidden();
      }
      if (!(await checkWritable(bId))) {
        return subscriptionExpiredResponse();
      }
      // `feeFrom: null` says the edit is about something else, so a screen that is out of date can't
      // bring an old fee back. Without it the new fee starts now and past months keep theirs.
      const oldFee = Number(aRows[0].monthly_fee);
      const newFee = payload.feeFrom === null ? oldFee : a.monthlyFee;
      const feeFrom = (payload.feeFrom as string | null | undefined) ??
        defaultFeeStart(aRows[0].last_paid as string | null, getMoroccoMonthKey());
      let feeHistory = readFeeHistory(aRows[0].fee_history);
      if (newFee !== oldFee) {
        feeHistory = feeHistoryAfterChange(
          { monthlyFee: oldFee, feeHistory }, newFee, feeFrom, String(aRows[0].start_month));
      }
      await sql`
        update syndic_apartments set
          unit_label = ${readText(a.unitLabel, 60)},
          resident_name = ${readText(a.residentName, 120)},
          phone = ${readText(a.phone, 40)},
          monthly_fee = ${newFee},
          fee_history = ${JSON.stringify(feeHistory)}::jsonb,
          billing_cycle = ${normalizeBillingCycle(a.billingCycle)},
          active = ${a.active !== false}
        where id = ${a.id}
      `;
      await writeAuditLog(sql, {
        buildingId: bId,
        identity,
        role: callerRole,
        action: "update_apartment",
        summary: newFee === oldFee
          ? `${a.unitLabel} (${newFee} MAD)`
          : `${a.unitLabel} (${oldFee} → ${newFee} MAD, dès ${feeFrom})`,
      });
    } else if (action === "record_payment" || action === "record_payments_batch") {
      const batch = action === "record_payments_batch";
      const list = (batch ? payload.payments : [payload.payment]) as Payment[];
      if (!Array.isArray(list) || !list.length || !list.every(validReceipt) ||
          new Set(list.map(p => p.id)).size !== list.length ||
          list.some(p => p.buildingId !== list[0].buildingId)) {
        return badRequest("invalid_payment", "Valid payments for one building are required");
      }
      const buildingId = list[0].buildingId;
      const callerRole = await checkRole(buildingId, ["syndic", "assistant"]);
      if (!callerRole) return forbidden();
      if (!(await checkWritable(buildingId))) return subscriptionExpiredResponse();
      const batchAptIds = Array.from(new Set(list.map((p) => p.apartmentId)));
      const aptCountRows = await sql`
        select count(*)::int as cnt
        from syndic_apartments
        where building_id = ${buildingId} and id = any(${batchAptIds})
      `;
      if (Number(aptCountRows[0]?.cnt ?? 0) !== batchAptIds.length) {
        return badRequest("invalid_apartment", "One or more apartments do not belong to target building");
      }
      const outcome = await insertReceipts(sql, list);
      if (outcome === "number_taken") {
        return NextResponse.json({ ok: false, error: "receipt_number_taken",
          message: "Ce numéro de reçu vient d'être utilisé. Actualisez puis réessayez." }, { status: 409 });
      }
      if (outcome === "conflict") {
        return NextResponse.json({ ok: false, error: "payment_conflict",
          message: "Ce mois est déjà réglé, ou le montant dépasse le reste à payer. Aucun paiement ajouté." }, { status: 409 });
      }
      if (outcome === "inserted") {
        const total = list.reduce((sum, p) => sum + Math.round(p.amount * 100), 0) / 100;
        await writeAuditLog(sql, {
          buildingId, identity, role: callerRole, action,
          summary: batch ? `${list.length} mois (${total} MAD)` :
            `${list[0].receiptNumber} • ${list[0].monthKey} (${total} MAD)`,
        });
      }
    } else if (action === "cancel_payment") {
      const paymentId = String(payload.paymentId ?? "").trim();
      if (!paymentId) {
        return badRequest("invalid_payment_id", "paymentId is required");
      }
      const pRows = await sql`
        select building_id, receipt_number, month_key from syndic_payments where id = ${paymentId} limit 1
      `;
      if (pRows[0]) {
        const bId = String(pRows[0].building_id);
        const callerRole = await checkRole(bId, ["syndic", "assistant"]);
        if (!callerRole) {
          return forbidden();
        }
        if (!(await checkWritable(bId))) {
          return subscriptionExpiredResponse();
        }
        await sql`delete from syndic_payments where id = ${paymentId}`;
        await writeAuditLog(sql, {
          buildingId: bId,
          identity,
          role: callerRole,
          action: "cancel_payment",
          summary: `${String(pRows[0].receipt_number ?? paymentId)} (${String(pRows[0].month_key ?? "")})`,
        });
      }
    } else if (action === "add_expense") {
      const e = payload.expense as Expense | undefined;
      if (
        !e ||
        !e.id?.trim() || e.id.startsWith("cx-") ||
        !e.buildingId?.trim() ||
        !e.description?.trim() ||
        !isPositiveFinite(e.amount) || readNumber(e.amount) === null ||
        !EXPENSE_CATEGORIES.some((c) => c === e.category) ||
        !isDateKey(e.expenseDate) ||
        !isValidOptionalImageDataUrl(e.receiptPhotoUrl)
      ) {
        return badRequest("invalid_expense", "Expense id, buildingId, category, date, description, positive amount and valid image are required");
      }
      const callerRole = await checkRole(e.buildingId, ["syndic", "assistant"]);
      if (!callerRole) {
        return forbidden();
      }
      if (!(await checkWritable(e.buildingId))) {
        return subscriptionExpiredResponse();
      }
      await sql`
        insert into syndic_expenses (
          id, building_id, category, amount, expense_date, description, receipt_photo_url, created_at
        ) values (
          ${e.id}, ${e.buildingId}, ${e.category}, ${e.amount}, ${e.expenseDate},
          ${readText(e.description, 500)}, ${e.receiptPhotoUrl || null}, ${isoOrNow(e.createdAt)}
        ) on conflict (id) do nothing
      `;
      await writeAuditLog(sql, {
        buildingId: e.buildingId,
        identity,
        role: callerRole,
        action: "add_expense",
        summary: `${e.description} (${e.amount} MAD)`,
      });
    } else if (action === "delete_expense") {
      const expenseId = String(payload.expenseId ?? "").trim();
      if (expenseId.startsWith("cx-")) return forbidden();
      if (!expenseId) {
        return badRequest("invalid_expense_id", "expenseId is required");
      }
      const eRows = await sql`
        select building_id, description, amount from syndic_expenses where id = ${expenseId} limit 1
      `;
      if (eRows[0]) {
        const bId = String(eRows[0].building_id);
        const callerRole = await checkRole(bId, ["syndic", "assistant"]);
        if (!callerRole) {
          return forbidden();
        }
        if (!(await checkWritable(bId))) {
          return subscriptionExpiredResponse();
        }
        await sql`delete from syndic_expenses where id = ${expenseId}`;
        await writeAuditLog(sql, {
          buildingId: bId,
          identity,
          role: callerRole,
          action: "delete_expense",
          summary: `${String(eRows[0].description ?? expenseId)} (${Number(eRows[0].amount ?? 0)} MAD)`,
        });
      }
    } else if (action === "submit_subscription_request") {
      const r = payload.request as SubscriptionRequest | undefined;
      if (
        !r ||
        !r.id?.trim() ||
        !r.buildingId?.trim() ||
        !Object.hasOwn(PLANS, String(r.plan)) ||
        !["virement", "cashplus"].includes(String(r.channel)) ||
        !isValidOptionalImageDataUrl(r.proofPhotoUrl)
      ) {
        return badRequest("invalid_request", "Valid subscription request payload and proof image are required");
      }
      if (!(await checkRole(r.buildingId, ["syndic", "assistant"]))) {
        return forbidden();
      }
      // Price, name, reference and status come from the server, never from the request.
      await sql`
        insert into syndic_subscription_requests (
          id, building_id, building_name, reference_code, plan, amount_mad, channel, proof_photo_url, note
        )
        select ${r.id}, id, name, ${getBuildingReferenceCode(r.buildingId)}, ${r.plan},
          ${PLANS[r.plan].priceMAD}, ${r.channel}, ${r.proofPhotoUrl || null}, ${readText(r.note, 500)}
        from syndic_buildings where id = ${r.buildingId}
        on conflict (id) do nothing
      `;
    } else if (action === "update_subscription_request") {
      const requestId = String(payload.requestId ?? "").trim();
      const status = String(payload.status ?? "pending").trim();
      if (!requestId || !["pending", "approved", "rejected"].includes(status)) {
        return badRequest("invalid_request_update", "Valid requestId and status are required");
      }
      // Approving also starts the plan, in the same statement: an approved payment can never leave
      // the building locked. Paid time that is left is kept, and approving twice adds nothing.
      const plan = await sql`
        with changed as (
          update syndic_subscription_requests set status = ${status}
          where id = ${requestId} and status <> ${status}
          returning building_id, plan
        )
        update syndic_buildings b
        set plan_status = 'active',
            plan_expires_at = case
              when b.plan_status = 'active' and b.plan_expires_at >= '2090-01-01T00:00:00Z'::timestamptz then b.plan_expires_at
              else greatest(
                b.trial_ends_at,
                greatest(now(), case when b.plan_status = 'active' then b.plan_expires_at end)
                  + make_interval(months => case c.plan when 'annual' then ${PLANS.annual.months}::int else ${PLANS.semi_annual.months}::int end))
            end
        from changed c
        where b.id = c.building_id and ${status} = 'approved'
        returning b.id, b.plan_expires_at
      `;
      return NextResponse.json({
        mode: "neon",
        ok: true,
        ...(plan[0] && {
          buildingId: String(plan[0].id),
          planExpiresAt: new Date(String(plan[0].plan_expires_at)).toISOString(),
        }),
      });
    } else if (action === "reset_demo") {
      // This empties every table. It is a local development tool and nothing else.
      if (clerkActive || process.env.NODE_ENV === "production") {
        return forbidden("The demo reset is only available in local development");
      }
      await sql`truncate table syndic_audit_logs, syndic_tickets, syndic_announcements, syndic_memberships, syndic_subscription_requests, syndic_expenses, syndic_payments, syndic_apartments, syndic_buildings cascade`;
      await seedNeonDatabase(sql);
      if (identity) {
        await claimUnownedLegacyBuildingsIfNeeded(sql, identity);
      }
    } else if (action === "invite_member") {
      const buildingId = String(payload.buildingId ?? "").trim();
      const email = String(payload.email ?? "").trim().toLowerCase();
      const rawRole = String(payload.role ?? "tenant").trim().toLowerCase();
      const apartmentId = payload.apartmentId
        ? String(payload.apartmentId).trim()
        : null;
      const displayName = String(payload.displayName ?? "").trim();

      if (!buildingId || !isValidEmail(email)) {
        return badRequest("invalid_invite", "Valid buildingId and email address are required");
      }
      if (rawRole !== "assistant" && rawRole !== "tenant") {
        return badRequest("invalid_role", "Invite role must be assistant or tenant");
      }

      const callerRole = await checkRole(
        buildingId,
        rawRole === "assistant" ? ["syndic"] : ["syndic", "assistant"]
      );
      if (!callerRole) {
        return forbidden(
          rawRole === "assistant"
            ? "Only the principal syndic can invite building admins"
            : "Insufficient permissions to invite members"
        );
      }
      if (!(await checkWritable(buildingId))) {
        return subscriptionExpiredResponse();
      }

      if (apartmentId) {
        const aptCheck = await sql`
          select 1 from syndic_apartments
          where id = ${apartmentId} and building_id = ${buildingId}
          limit 1
        `;
        if (!aptCheck[0]) {
          return badRequest("invalid_apartment", "Apartment does not belong to target building");
        }
      }

      const existingRows = await sql`
        select * from syndic_memberships
        where building_id = ${buildingId} and lower(email) = ${email}
        limit 1
      `;
      if (existingRows[0] && String(existingRows[0].role) === "syndic") {
        return badRequest("cannot_downgrade_owner", "Cannot overwrite the principal syndic account");
      }

      const memId = existingRows[0]
        ? String(existingRows[0].id)
        : `mem-${crypto.randomUUID().slice(0, 8)}`;
      const inviteToken = crypto.randomUUID();
      const keepActive =
        existingRows[0] && String(existingRows[0].status) === "active";

      const upserted = await sql`
        insert into syndic_memberships (
          id, building_id, email, clerk_user_id, role, apartment_id,
          display_name, invite_token, status, invited_by
        ) values (
          ${memId}, ${buildingId}, ${email},
          ${keepActive ? String(existingRows[0].clerk_user_id ?? "") || null : null},
          ${rawRole}, ${apartmentId || null}, ${displayName},
          ${inviteToken}, ${keepActive ? "active" : "invited"},
          ${identity?.userId ?? null}
        )
        on conflict (building_id, email) do update set
          role = excluded.role,
          apartment_id = excluded.apartment_id,
          display_name = case when excluded.display_name <> '' then excluded.display_name else syndic_memberships.display_name end,
          invite_token = case when syndic_memberships.status = 'active' then syndic_memberships.invite_token else excluded.invite_token end,
          status = case when syndic_memberships.status = 'active' then 'active' else 'invited' end,
          invited_by = excluded.invited_by
        returning *
      `;

      await writeAuditLog(sql, {
        buildingId,
        identity,
        role: callerRole,
        action: "invite_member",
        summary: `${email} (${rawRole})`,
      });

      return NextResponse.json({
        mode: "neon",
        ok: true,
        membership: mapMembershipRow(upserted[0] as Record<string, unknown>, true),
      });
    } else if (action === "update_member_role") {
      const membershipId = String(payload.membershipId ?? "").trim();
      const rawRole = String(payload.role ?? "").trim().toLowerCase();
      const hasApt = "apartmentId" in payload;
      const apartmentId = payload.apartmentId
        ? String(payload.apartmentId).trim()
        : null;

      if (!membershipId || (rawRole !== "assistant" && rawRole !== "tenant")) {
        return badRequest("invalid_role_update", "Valid membershipId and assistant|tenant role required");
      }

      const mRows = await sql`
        select * from syndic_memberships where id = ${membershipId} limit 1
      `;
      const target = mRows[0];
      if (!target) {
        return NextResponse.json({ mode: "error", ok: false, error: "not_found" }, { status: 404 });
      }
      if (String(target.role) === "syndic") {
        return badRequest("cannot_modify_syndic", "Cannot change the principal syndic role");
      }
      const targetBuildingId = String(target.building_id);
      const existingRole = normalizeMemberRole(target.role);
      const isRoleChange = rawRole !== existingRole;
      const callerRole = await checkRole(
        targetBuildingId,
        isRoleChange || existingRole === "assistant"
          ? ["syndic"]
          : ["syndic", "assistant"]
      );
      if (!callerRole) {
        return forbidden("Insufficient permissions to update this member");
      }
      if (!(await checkWritable(targetBuildingId))) {
        return subscriptionExpiredResponse();
      }

      if (hasApt && apartmentId) {
        const aptCheck = await sql`
          select 1 from syndic_apartments
          where id = ${apartmentId} and building_id = ${targetBuildingId}
          limit 1
        `;
        if (!aptCheck[0]) {
          return badRequest("invalid_apartment", "Apartment does not belong to target building");
        }
      }

      const updated = hasApt
        ? await sql`
            update syndic_memberships
            set role = ${rawRole}, apartment_id = ${apartmentId}
            where id = ${membershipId}
            returning *
          `
        : await sql`
            update syndic_memberships
            set role = ${rawRole}
            where id = ${membershipId}
            returning *
          `;

      await writeAuditLog(sql, {
        buildingId: targetBuildingId,
        identity,
        role: callerRole,
        action: "update_member_role",
        summary: `${String(target.email)} -> ${rawRole}`,
      });

      return NextResponse.json({
        mode: "neon",
        ok: true,
        membership: mapMembershipRow(updated[0] as Record<string, unknown>, true),
      });
    } else if (action === "approve_member") {
      const membershipId = String(payload.membershipId ?? "").trim();
      const apartmentId = payload.apartmentId ? String(payload.apartmentId).trim() : null;
      const mRows = membershipId
        ? await sql`select * from syndic_memberships where id = ${membershipId} limit 1`
        : [];
      const target = mRows[0];
      if (!target || String(target.status) !== "pending") {
        return NextResponse.json({ mode: "error", ok: false, error: "not_found" }, { status: 404 });
      }
      const targetBuildingId = String(target.building_id);
      const callerRole = await checkRole(targetBuildingId, ["syndic", "assistant"]);
      if (!callerRole) return forbidden();
      if (!(await checkWritable(targetBuildingId))) return subscriptionExpiredResponse();
      if (apartmentId) {
        const aptCheck = await sql`
          select 1 from syndic_apartments where id = ${apartmentId} and building_id = ${targetBuildingId} limit 1
        `;
        if (!aptCheck[0]) return badRequest("invalid_apartment", "Apartment does not belong to target building");
      }
      const approved = await sql`
        update syndic_memberships
        set status = 'active', role = 'tenant', accepted_at = now(),
            apartment_id = coalesce(${apartmentId}, apartment_id)
        where id = ${membershipId} and status = 'pending'
        returning *
      `;
      await writeAuditLog(sql, {
        buildingId: targetBuildingId,
        identity,
        role: callerRole,
        action: "approve_member",
        summary: String(target.email),
      });
      return NextResponse.json({
        mode: "neon",
        ok: true,
        membership: approved[0] ? mapMembershipRow(approved[0] as Record<string, unknown>, true) : null,
      });
    } else if (action === "rotate_join_code") {
      const buildingId = String(payload.buildingId ?? "").trim();
      if (!buildingId || !(await checkRole(buildingId, ["syndic"]))) return forbidden();
      const joinCode = await ensureJoinCode(sql, buildingId, true);
      await writeAuditLog(sql, { buildingId, identity, role: "syndic", action: "rotate_join_code", summary: "" });
      return NextResponse.json({ mode: "neon", ok: true, joinCode });
    } else if (action === "revoke_member") {
      const membershipId = String(payload.membershipId ?? "").trim();
      if (!membershipId) {
        return badRequest("invalid_membership_id", "membershipId is required");
      }
      const mRows = await sql`
        select * from syndic_memberships where id = ${membershipId} limit 1
      `;
      const target = mRows[0];
      if (!target) {
        return NextResponse.json({ mode: "error", ok: false, error: "not_found" }, { status: 404 });
      }
      const targetRole = normalizeMemberRole(target.role);
      if (targetRole === "syndic") {
        return badRequest("cannot_revoke_syndic", "Cannot revoke the principal syndic");
      }
      const callerRole = await checkRole(
        String(target.building_id),
        targetRole === "assistant" ? ["syndic"] : ["syndic", "assistant"]
      );
      if (!callerRole) {
        return forbidden();
      }
      if (!(await checkWritable(String(target.building_id)))) {
        return subscriptionExpiredResponse();
      }
      await sql`
        update syndic_memberships set status = 'revoked' where id = ${membershipId}
      `;
      await writeAuditLog(sql, {
        buildingId: String(target.building_id),
        identity,
        role: callerRole,
        action: "revoke_member",
        summary: String(target.email),
      });
    } else if (action === "transfer_ownership") {
      const buildingId = String(payload.buildingId ?? "").trim();
      const targetMembershipId = String(payload.targetMembershipId ?? "").trim();
      if (!buildingId || !targetMembershipId) {
        return badRequest("invalid_transfer", "buildingId and targetMembershipId are required");
      }
      if (!(await checkRole(buildingId, ["syndic"]))) {
        return forbidden("Only the principal syndic can transfer building ownership");
      }
      if (!(await checkWritable(buildingId))) {
        return subscriptionExpiredResponse();
      }

      const targetRows = await sql`
        select * from syndic_memberships
        where id = ${targetMembershipId} and building_id = ${buildingId}
        limit 1
      `;
      const target = targetRows[0];
      if (!target) {
        return NextResponse.json({ mode: "error", ok: false, error: "not_found" }, { status: 404 });
      }
      const targetUserId = String(target.clerk_user_id ?? "").trim();
      if (String(target.status) !== "active" || !targetUserId) {
        return badRequest(
          "target_must_be_active",
          "The target member must first accept their invitation before receiving Syndic ownership"
        );
      }
      if (normalizeMemberRole(target.role) === "syndic") {
        return badRequest("already_syndic", "Target member is already the principal syndic");
      }

      // All or nothing: a building must never end up with no syndic, or two. The former syndic
      // keeps assistant access.
      const steps = [
        sql`
          update syndic_memberships
          set role = 'assistant'
          where building_id = ${buildingId} and role = 'syndic'
        `,
      ];
      if (identity) {
        const callerEmail = identity.primaryEmail || `${identity.userId}@clerk.local`;
        steps.push(sql`
          insert into syndic_memberships (
            id, building_id, email, clerk_user_id, role, display_name,
            invite_token, status, invited_by, accepted_at
          ) values (
            ${`mem-${crypto.randomUUID().slice(0, 8)}`}, ${buildingId}, ${callerEmail},
            ${identity.userId}, 'assistant', ${identity.fullName},
            ${crypto.randomUUID()}, 'active', ${identity.userId}, now()
          )
          on conflict (building_id, email) do update set
            role = 'assistant',
            clerk_user_id = excluded.clerk_user_id,
            status = 'active'
        `);
      }
      steps.push(
        sql`
          update syndic_memberships
          set role = 'syndic', status = 'active'
          where id = ${targetMembershipId}
        `,
        sql`
          update syndic_buildings
          set owner_id = ${targetUserId}
          where id = ${buildingId}
        `
      );
      await sql.transaction(steps);

      await writeAuditLog(sql, {
        buildingId,
        identity,
        role: "syndic",
        action: "transfer_ownership",
        summary: `Syndic -> ${String(target.display_name || target.email)}`,
      });

      return NextResponse.json({
        mode: "neon",
        ok: true,
        targetMembershipId,
        newRole: "assistant",
      });
    } else if (action === "create_announcement") {
      const buildingId = String(payload.buildingId ?? "").trim();
      const title = String(payload.title ?? "").trim().slice(0, 140);
      const annBody = String(payload.body ?? "").trim().slice(0, 2000);
      const rawCat = String(payload.category ?? "info").trim().toLowerCase() as AnnouncementCategory;
      const category: AnnouncementCategory = ANNOUNCEMENT_CATEGORIES.has(rawCat)
        ? rawCat
        : "info";
      const pinned = Boolean(payload.pinned);

      if (!buildingId || !title || !annBody) {
        return badRequest("invalid_announcement", "buildingId, title and body are required");
      }
      const callerRole = await checkRole(buildingId, ["syndic", "assistant"]);
      if (!callerRole) {
        return forbidden();
      }
      if (!(await checkWritable(buildingId))) {
        return subscriptionExpiredResponse();
      }

      const id = String(payload.id ?? "").trim() || `ann-${crypto.randomUUID().slice(0, 8)}`;
      const authorName = identity?.fullName || "Syndic";
      const createdAt = isoOrNow(payload.createdAt);

      const inserted = await sql`
        insert into syndic_announcements (
          id, building_id, title, body, category, pinned, author_name, created_at
        ) values (
          ${id}, ${buildingId}, ${title}, ${annBody}, ${category}, ${pinned}, ${authorName}, ${createdAt}
        )
        on conflict (id) do update set
          title = excluded.title,
          body = excluded.body,
          category = excluded.category,
          pinned = excluded.pinned
        where syndic_announcements.building_id = excluded.building_id
        returning *
      `;
      if (!inserted[0]) {
        return NextResponse.json({ mode: "error", ok: false, error: "id_conflict" }, { status: 409 });
      }

      await writeAuditLog(sql, {
        buildingId,
        identity,
        role: callerRole,
        action: "create_announcement",
        summary: `${title} (${category})`,
      });

      return NextResponse.json({
        mode: "neon",
        ok: true,
        announcement: mapAnnouncement(inserted[0] as Record<string, unknown>),
      });
    } else if (action === "toggle_announcement_pin") {
      const announcementId = String(payload.announcementId ?? "").trim();
      if (!announcementId) {
        return badRequest("invalid_announcement_id", "announcementId is required");
      }
      const rows = await sql`
        select building_id, pinned from syndic_announcements where id = ${announcementId} limit 1
      `;
      if (!rows[0]) {
        return NextResponse.json({ mode: "error", ok: false, error: "not_found" }, { status: 404 });
      }
      const bId = String(rows[0].building_id);
      if (!(await checkRole(bId, ["syndic", "assistant"]))) {
        return forbidden();
      }
      if (!(await checkWritable(bId))) {
        return subscriptionExpiredResponse();
      }
      await sql`
        update syndic_announcements set pinned = ${!Boolean(rows[0].pinned)} where id = ${announcementId}
      `;
    } else if (action === "delete_announcement") {
      const announcementId = String(payload.announcementId ?? "").trim();
      if (!announcementId) {
        return badRequest("invalid_announcement_id", "announcementId is required");
      }
      const rows = await sql`
        select building_id, title from syndic_announcements where id = ${announcementId} limit 1
      `;
      if (rows[0]) {
        const bId = String(rows[0].building_id);
        const callerRole = await checkRole(bId, ["syndic", "assistant"]);
        if (!callerRole) {
          return forbidden();
        }
        if (!(await checkWritable(bId))) {
          return subscriptionExpiredResponse();
        }
        await sql`delete from syndic_announcements where id = ${announcementId}`;
        await writeAuditLog(sql, {
          buildingId: bId,
          identity,
          role: callerRole,
          action: "delete_announcement",
          summary: String(rows[0].title ?? announcementId),
        });
      }
    } else if (action === "create_ticket") {
      const buildingId = String(payload.buildingId ?? "").trim();
      const title = String(payload.title ?? "").trim().slice(0, 140);
      const description = String(payload.description ?? "").trim().slice(0, 1500);
      const rawCat = String(payload.category ?? "autre").trim().toLowerCase() as TicketCategory;
      const category: TicketCategory = TICKET_CATEGORIES.has(rawCat) ? rawCat : "autre";
      let unitLabel = String(payload.unitLabel ?? "").trim().slice(0, 40);
      let apartmentId = payload.apartmentId ? String(payload.apartmentId).trim() : null;
      const rawPhoto = typeof payload.photoUrl === "string" && payload.photoUrl.trim()
        ? payload.photoUrl.trim()
        : null;

      if (!buildingId || !title) {
        return badRequest("invalid_ticket", "buildingId and title are required");
      }
      if (!isValidOptionalImageDataUrl(rawPhoto)) {
        return badRequest("invalid_photo", "Photo must be a JPEG, PNG or WebP image under 1.5MB");
      }

      const member = clerkActive && identity
        ? await getUserBuildingMembership(sql, buildingId, identity)
        : { role: "syndic" as const, apartmentId: null };
      if (!member) {
        return forbidden();
      }
      const callerRole = member.role;
      if (!(await checkWritable(buildingId))) {
        return subscriptionExpiredResponse();
      }
      // A resident always reports from their own apartment.
      if (callerRole === "tenant") apartmentId = member.apartmentId;
      if (apartmentId) {
        const unit = await sql`
          select unit_label from syndic_apartments where id = ${apartmentId} and building_id = ${buildingId}
        `;
        if (!unit[0]) return badRequest("invalid_apartment", "Apartment does not belong to target building");
        unitLabel = String(unit[0].unit_label);
      }

      const id = String(payload.id ?? "").trim() || `tkt-${crypto.randomUUID().slice(0, 8)}`;
      const reporterName = identity?.fullName || "Syndic";
      const reporterEmail = identity?.primaryEmail || "";
      const nowIso = isoOrNow(payload.createdAt);

      const inserted = await sql`
        insert into syndic_tickets (
          id, building_id, apartment_id, unit_label, reporter_name, reporter_email,
          title, description, category, status, photo_url, admin_note, created_at, updated_at
        ) values (
          ${id}, ${buildingId}, ${apartmentId},
          ${unitLabel}, ${reporterName}, ${reporterEmail}, ${title}, ${description},
          ${category}, 'open', ${rawPhoto}, '', ${nowIso}, ${nowIso}
        )
        on conflict (id) do nothing
        returning *
      `;

      await writeAuditLog(sql, {
        buildingId,
        identity,
        role: callerRole,
        action: "create_ticket",
        summary: `${title}${unitLabel ? ` (${unitLabel})` : ""}`,
      });

      return NextResponse.json({
        mode: "neon",
        ok: true,
        ticket: inserted[0]
          ? mapTicket(inserted[0] as Record<string, unknown>, origin)
          : null,
      });
    } else if (action === "update_ticket_status") {
      const ticketId = String(payload.ticketId ?? "").trim();
      const rawStatus = String(payload.status ?? "").trim().toLowerCase() as TicketStatus;
      const adminNote = String(payload.adminNote ?? "").trim().slice(0, 500);
      if (!ticketId || !TICKET_STATUSES.has(rawStatus)) {
        return badRequest("invalid_ticket_update", "Valid ticketId and status required");
      }
      const rows = await sql`
        select building_id, title from syndic_tickets where id = ${ticketId} limit 1
      `;
      if (!rows[0]) {
        return NextResponse.json({ mode: "error", ok: false, error: "not_found" }, { status: 404 });
      }
      const bId = String(rows[0].building_id);
      const callerRole = await checkRole(bId, ["syndic", "assistant"]);
      if (!callerRole) {
        return forbidden();
      }
      if (!(await checkWritable(bId))) {
        return subscriptionExpiredResponse();
      }

      const updated = await sql`
        update syndic_tickets
        set status = ${rawStatus}, admin_note = ${adminNote}, updated_at = now()
        where id = ${ticketId}
        returning *
      `;

      await writeAuditLog(sql, {
        buildingId: bId,
        identity,
        role: callerRole,
        action: "update_ticket_status",
        summary: `${String(rows[0].title)} -> ${rawStatus}`,
      });

      return NextResponse.json({
        mode: "neon",
        ok: true,
        ticket: updated[0]
          ? mapTicket(updated[0] as Record<string, unknown>, origin)
          : null,
      });
    } else if (action === "delete_ticket") {
      const ticketId = String(payload.ticketId ?? "").trim();
      if (!ticketId) {
        return badRequest("invalid_ticket_id", "ticketId is required");
      }
      const rows = await sql`
        select building_id, title from syndic_tickets where id = ${ticketId} limit 1
      `;
      if (rows[0]) {
        const bId = String(rows[0].building_id);
        const callerRole = await checkRole(bId, ["syndic", "assistant"]);
        if (!callerRole) {
          return forbidden();
        }
        if (!(await checkWritable(bId))) {
          return subscriptionExpiredResponse();
        }
        await sql`delete from syndic_tickets where id = ${ticketId}`;
        await writeAuditLog(sql, {
          buildingId: bId,
          identity,
          role: callerRole,
          action: "delete_ticket",
          summary: String(rows[0].title ?? ticketId),
        });
      }
    }

    return NextResponse.json({ mode: "neon", ok: true });
  } catch (error) {
    console.error("[api/workspace POST]", error);
    return NextResponse.json(
      {
        mode: "error",
        ok: false,
        message: "Internal server error",
      },
      { status: 500 }
    );
  }
}
