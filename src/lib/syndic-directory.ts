type DirectoryEmail = { id: string; emailAddress: string; verification?: { status: string } | null };

export function isVerifiedDirectoryFounder(emails: readonly DirectoryEmail[], founders: readonly string[]) {
  const allowed = new Set(founders);
  return emails.some((email) =>
    email.verification?.status === "verified" && allowed.has(email.emailAddress.trim().toLowerCase()));
}

export function getVerifiedDirectoryEmail(primaryId: string | null, emails: readonly DirectoryEmail[]) {
  return emails.find((email) => email.id === primaryId && email.verification?.status === "verified")
    ?.emailAddress.trim().toLowerCase() ?? "";
}

export function getDirectoryBuildingIds(userId: string, rows: readonly Record<string, unknown>[]) {
  return rows.filter((row) => row.owner_id === userId).map((row) => String(row.id));
}

export function readSyndicDirectoryEdit(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const { userId, grantId, fullName, phone, buildingName } = value as Record<string, unknown>;
  if (typeof userId !== "string" || !userId || typeof grantId !== "string" || !grantId ||
      typeof fullName !== "string" || typeof phone !== "string" || typeof buildingName !== "string") return null;
  return { userId, grantId, fullName: fullName.trim().slice(0, 120),
    phone: phone.trim().slice(0, 40), buildingName: buildingName.trim().slice(0, 120) };
}

export function readSyndicDirectoryLifetime(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { action, userId, buildingId } = value as Record<string, unknown>;
  if (action !== "grant_lifetime" ||
      typeof userId !== "string" || !/^user_[A-Za-z0-9_-]{1,120}$/.test(userId) ||
      typeof buildingId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(buildingId)) return null;
  return { userId, buildingId };
}

export function readSyndicDirectoryPlanGrant(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { action, userId, buildingId, months } = value as Record<string, unknown>;
  const pair = readSyndicDirectoryLifetime({ action: "grant_lifetime", userId, buildingId });
  if (!pair) return null;
  if (action === "grant_lifetime") return { ...pair, action } as const;
  if (action === "extend_subscription" && (months === 6 || months === 12)) {
    return { ...pair, action, months } as const;
  }
  return null;
}
