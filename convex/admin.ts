// Parse a comma- or whitespace-separated list of admin user IDs. Fail closed when unset.
export function parseAdminUserIds(raw: string | undefined): Set<string> {
  const ids = new Set<string>();
  if (!raw) return ids;
  for (const part of raw.split(/[\s,]+/)) {
    const id = part.trim();
    if (id) ids.add(id);
  }
  return ids;
}

export function isAdminId(userId: string, raw: string | undefined): boolean {
  return !!userId && parseAdminUserIds(raw).has(userId);
}
