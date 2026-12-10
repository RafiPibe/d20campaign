import { Fragment, type ReactNode } from "react";

// Open5e text is Markdown: **bold**, *italic* or _italic_, "- " lists and | tables |.
// Render inside a whitespace-pre-wrap element so line breaks stay.
export function Prose({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let prose: string[] = [];
  let rows: string[][] = [];
  const flushProse = () => {
    if (prose.length) out.push(inline(prose.join("\n").replace(/^- /gm, "• ")));
    prose = [];
  };
  const flushTable = () => {
    if (!rows.length) return;
    const [head, ...body] = rows;
    out.push(
      <table className="my-1 w-full border-collapse text-left whitespace-normal">
        <thead>
          <tr>
            {head.map((c, i) => (
              <th
                key={i}
                className="border-b border-line py-1 pr-2 font-medium text-fg"
              >
                {inline(c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td
                  key={j}
                  className="border-b border-line py-1 pr-2 align-top"
                >
                  {inline(c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>,
    );
    rows = [];
  };
  for (const line of text.split("\n").flatMap(unflatten)) {
    if (line.trim().startsWith("|")) {
      flushProse();
      const cells = line
        .trim()
        .replace(/^\||\|$/g, "")
        .split("|")
        .map((c) => c.trim());
      if (!cells.every((c) => /^:?-+:?$/.test(c))) rows.push(cells); // skip the |---| rule
    } else {
      flushTable();
      prose.push(line);
    }
  }
  flushProse();
  flushTable();
  return out.map((n, i) => <Fragment key={i}>{n}</Fragment>);
}

// A few Open5e spells squash a table onto one line:
// "Table: Omens | Omen | Result | |---|---| | Weal | Good | Then more text."
function unflatten(line: string): string[] {
  if (line.trim().startsWith("|") || !/\|\s*:?-{3,}/.test(line)) return [line];
  const start = line.indexOf("|");
  const end = line.lastIndexOf("|") + 1;
  const rows = line
    .slice(start, end)
    .replace(/\|\s+\|/g, "|\n|")
    .split("\n");
  return [line.slice(0, start).trim(), ...rows, line.slice(end).trim()];
}

const MARK = /(\*\*[^*\n]+\*\*|\*[^*\s][^*\n]*\*|(?<!\w)_[^_\n]+_(?!\w))/;

function inline(s: string): ReactNode[] {
  return s.split(MARK).map((part, i) =>
    i % 2 === 0 ? (
      part
    ) : part.startsWith("**") ? (
      <strong key={i} className="font-medium text-fg">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <em key={i}>{part.slice(1, -1)}</em>
    ),
  );
}
