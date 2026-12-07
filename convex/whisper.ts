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
