// Pure, so it can be tested with plain node.
// "/w John DnD hi there" -> { name: "John DnD", text: "hi there" }. Longest name wins,
// so "John DnD" beats "John". No match means the caller whispers the whole text to the DM.
export function matchRecipient<T extends { name: string }>(
  rest: string,
  members: T[],
) {
  const lower = rest.toLowerCase();
  const hit = [...members]
    .sort((a, b) => b.name.length - a.name.length)
    .find((m) => lower.startsWith(m.name.toLowerCase() + " "));
  return hit ? { member: hit, text: rest.slice(hit.name.length).trim() } : null;
}

/** Whether a campaign member may see a message (whispers, GM rolls, and secret rolls). */
export function canSeeMessage(
  m: {
    userId: string;
    toDm: boolean;
    selfOnly?: boolean;
    toUserId?: string;
  },
  me: { userId: string; role: string },
) {
  if (m.toUserId) return m.userId === me.userId || m.toUserId === me.userId;
  if (m.toDm || m.selfOnly) return me.role === "dm" || m.userId === me.userId;
  return true;
}
