// Pure, so it can be tested with plain node.
export type Suggestion = { value: string; label: string; hint: string };

const COMMANDS: Suggestion[] = [
  { value: "/r ", label: "/r", hint: "roll for everyone" },
  { value: "/gr ", label: "/gr", hint: "GM roll, only the DM sees it" },
  { value: "/sr ", label: "/sr", hint: "secret roll, only you see it" },
  { value: "/w ", label: "/w", hint: "whisper to a player or the DM" },
];
const DM_COMMANDS: Suggestion[] = [{ value: "/clearchat", label: "/clearchat", hint: "DM: delete the whole chat history" }];

// "/" lists commands; "/w jo" lists players whose name starts with "jo".
export function suggest(input: string, names: string[], isDm = false): Suggestion[] {
  if (/^\/\S*$/.test(input)) {
    const typed = input.toLowerCase();
    return [...COMMANDS, ...(isDm ? DM_COMMANDS : [])].filter((c) => c.label.startsWith(typed) && c.value !== input);
  }
  const partial = input.match(/^\/w (.*)$/i)?.[1];
  if (partial === undefined) return [];
  const lower = partial.toLowerCase();
  // A full name plus a space means the message has started: stop suggesting.
  if (names.some((n) => lower.startsWith(n.toLowerCase() + " "))) return [];
  return names
    .filter((n) => n.toLowerCase().startsWith(lower))
    .slice(0, 6)
    .map((n) => ({ value: `/w ${n} `, label: n, hint: "whisper" }));
}
