import {
  getAuthenticatedClerkIdentity,
  getUserBuildingMembership,
  isClerkServerConfigured,
  isFounderIdentity,
} from "@/lib/auth-server";
import { ensureNeonSchema, getSql } from "@/lib/neon";
import { decodeImageDataUrl, isPhotoKind, isValidPhotoSignature } from "@/lib/photo-links";

const notFound = () => Response.json({ error: "not_found" }, { status: 404 });

/** Serves one stored photo to a signed link, or to a signed-in member of its building. */
export async function GET(
  request: Request,
  context: { params: Promise<{ kind: string; id: string }> }
) {
  const { kind, id } = await context.params;
  const sql = getSql();
  if (!sql || !isPhotoKind(kind)) return notFound();

  try {
    const clerkActive = isClerkServerConfigured();
    const signed = isValidPhotoSignature(kind, id, new URL(request.url).searchParams);
    const identity = clerkActive && !signed ? await getAuthenticatedClerkIdentity() : null;
    if (clerkActive && !signed && !identity) return notFound();

    await ensureNeonSchema();
    const rows =
      kind === "expense"
        ? await sql`select building_id, receipt_photo_url as photo from syndic_expenses where id = ${id}`
        : kind === "ticket"
          ? await sql`select building_id, photo_url as photo from syndic_tickets where id = ${id}`
          : await sql`select building_id, proof_photo_url as photo from syndic_subscription_requests where id = ${id}`;
    const row = rows[0];
    if (!row?.photo) return notFound();

    if (identity && !(kind === "proof" && isFounderIdentity(identity))) {
      const member = await getUserBuildingMembership(sql, String(row.building_id), identity);
      if (!member || (kind === "proof" && member.role === "tenant")) return notFound();
    }

    const image = decodeImageDataUrl(String(row.photo));
    if (!image) return notFound();
    return new Response(image.bytes, {
      headers: {
        "Content-Type": image.type,
        "Content-Disposition": "inline",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error) {
    console.error("[api/photo GET]", error);
    return Response.json({ error: "Internal server error" }, { status: 500 });
  }
}
