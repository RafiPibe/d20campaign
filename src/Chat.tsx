import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { EyeOff, X } from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import { errorText } from "./errors";
import { suggest, type Suggestion } from "./suggest";
import { rollOptions } from "../convex/sheetRolls";
import { HIT_DICE } from "../convex/dice";
import { useSettings } from "./settings";

const QUICK_DICE = [4, 6, 8, 10, 12, 20, 100];

export function Chat({
  campaignId,
  hidden,
}: {
  campaignId: Id<"campaigns">;
  hidden: Set<string>;
}) {
  const { chatSize, autoDamage } = useSettings();
  // A weapon's damage, offered after its attack roll ("/r Flail").
  const [damage, setDamage] = useState<{
    cmd: string;
    expr: string;
    label: string;
  } | null>(null);
  // Rolls still tumbling on the map stay out of chat until their dice land.
  const messages = useQuery(api.messages.list, { campaignId })?.filter(
    (m) => !hidden.has(m._id),
  );
  const send = useMutation(api.messages.send);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Autocomplete: commands after "/", player names after "/w ", sheet rolls after "/r ".
  const campaign = useQuery(api.campaigns.get, { campaignId });
  const names =
    campaign?.members
      .filter((m) => m.userId !== campaign.me.userId)
      .map((m) => m.name) ?? [];
  const sheet = useQuery(api.sheets.get, { campaignId });
  const options = suggest(
    body,
    names,
    campaign?.me.role === "dm",
    sheet ? rollOptions(sheet) : [],
  );
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages?.length]);

  const submit = (text: string) => {
    setError(null);
    send({ campaignId, body: text }).then(
      (r) => {
        if (text === body) setBody("");
        const d = r?.damage;
        if (!d) return;
        if (autoDamage) submit(`/${d.cmd} ${d.expr} ${d.label}`);
        else setDamage(d);
      },
      (e) => setError(errorText(e)),
    );
  };

  return (
    <>
      <div
        ref={scroller}
        className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 py-3"
        style={{ fontSize: chatSize, lineHeight: 1.45 }}
        aria-live="polite"
      >
        {messages?.length === 0 && (
          <p className="px-2 text-[13px] text-fg3">
            No messages yet. Roll for initiative with /r 1d20
          </p>
        )}
        {messages?.map((m, i) => (
          <Message
            key={m._id}
            m={m}
            grouped={
              i > 0 &&
              messages[i - 1].userId === m.userId &&
              !m.roll &&
              !messages[i - 1].roll
            }
          />
        ))}
      </div>

      <div className="shrink-0 border-t border-line p-3">
        {damage && (
          <div className="mb-2 flex items-center gap-1 rounded-[8px] border border-line bg-card p-1">
            <button
              autoFocus
              onClick={() => {
                submit(`/${damage.cmd} ${damage.expr} ${damage.label}`);
                setDamage(null);
              }}
              className="flex h-7 min-w-0 flex-1 items-center gap-2 rounded-[6px] px-2 text-left text-[13px] hover:bg-raised"
            >
              <span className="truncate">
                Roll for damage · {damage.label.replace(/ damage$/, "")}
              </span>
              <span className="ml-auto text-[12px] text-fg3 tabular-nums">
                {damage.expr}
              </span>
            </button>
            <button
              aria-label="Skip the damage roll"
              title="Skip"
              onClick={() => setDamage(null)}
              className="grid size-7 shrink-0 place-items-center rounded-[6px] text-fg3 hover:bg-raised hover:text-fg"
            >
              <X size={14} strokeWidth={1.75} />
            </button>
          </div>
        )}
        <div className="mb-2 flex gap-1">
          {QUICK_DICE.map((d) => (
            <button
              key={d}
              onClick={() => submit(`/r 1d${d}`)}
              className="h-7 flex-1 rounded-[6px] border border-line bg-card text-[12px] text-fg2 tabular-nums transition-colors hover:border-line-strong hover:text-fg"
            >
              d{d}
            </button>
          ))}
        </div>
        <SuggestInput
          value={body}
          onChange={setBody}
          options={options}
          onSubmit={() => submit(body)}
          placeholder="Message or /r 1d20+3"
          label="Chat message"
        />
        {error ? (
          <p className="mt-2 text-[12px] text-neg">{error}</p>
        ) : (
          <p className="mt-2 text-[12px] leading-4 text-fg3">
            <Kbd tip="Roll for everyone: /r 1d20+3, or a skill, weapon or spell from your sheet. Add adv or dis for advantage or disadvantage">
              /r
            </Kbd>{" "}
            roll{" "}
            {campaign?.me.role === "dm" && (
              <>
                <Kbd tip="GM roll: only the DM sees the result">/gr</Kbd> GM
                roll{" "}
              </>
            )}
            <Kbd tip="Secret roll: only you and the DM see it">/sr</Kbd> secret{" "}
            <Kbd tip={HP_TIP}>/hpr class</Kbd> HP <Kbd tip={AS_TIP}>/asr</Kbd>{" "}
            ability{" "}
            <Kbd tip="Whisper to a player, or to the DM with no name">
              /w name
            </Kbd>{" "}
            whisper
          </p>
        )}
      </div>
    </>
  );
}

export const AS_TIP =
  "Roll an ability score: 4d6, and the lowest die is dropped (shown as the minus)";

// "Barbarian d12 · Fighter d10 · …", shown on hover over /hpr.
export const HP_TIP =
  "Roll a level's hit points with your class's hit die, e.g. /hpr fighter+2 (Con modifier). " +
  Object.entries(HIT_DICE)
    .map(([c, d]) => `${c[0].toUpperCase()}${c.slice(1)} d${d}`)
    .join(" · ");

// Text box with the chat's autocomplete: arrows move, Tab or Enter picks, Escape hides.
export function SuggestInput({
  value: body,
  onChange,
  options: all,
  onSubmit,
  placeholder,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  options: Suggestion[];
  onSubmit: () => void;
  placeholder: string;
  label: string;
}) {
  const [active, setActive] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const options = dismissed ? [] : all;
  const pick = (value: string) => {
    onChange(value);
    setActive(0);
  };
  return (
    <form
      className="relative"
      onSubmit={(e) => {
        e.preventDefault();
        if (options.length) pick(options[active % options.length].value);
        else onSubmit();
      }}
    >
      {options.length > 0 && (
        <ul
          id="chat-suggestions"
          role="listbox"
          aria-label="Suggestions"
          className="absolute right-0 bottom-full left-0 z-30 mb-1 overflow-hidden rounded-[10px] border border-line bg-card p-1 shadow-[0_8px_24px_rgba(0,0,0,0.4)]"
        >
          {options.map((o, i) => (
            <li
              key={o.value}
              id={`chat-suggestion-${i}`}
              role="option"
              aria-selected={i === active % options.length}
              // mousedown, not click, so the input keeps focus
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o.value);
              }}
              className={`flex h-8 cursor-pointer items-center gap-3 rounded-[6px] px-2 text-[13px] ${i === active % options.length ? "bg-raised text-fg" : "text-fg2"}`}
            >
              <span className="font-medium">{o.label}</span>
              <span className="text-[12px] text-fg3">{o.hint}</span>
            </li>
          ))}
        </ul>
      )}
      <input
        value={body}
        onChange={(e) => {
          onChange(e.target.value);
          setActive(0);
          setDismissed(false);
        }}
        onKeyDown={(e) => {
          if (!options.length) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setActive(
              (a) =>
                (a + (e.key === "ArrowDown" ? 1 : options.length - 1)) %
                options.length,
            );
          } else if (e.key === "Tab") {
            e.preventDefault();
            pick(options[active % options.length].value);
          } else if (e.key === "Escape") {
            setDismissed(true);
          }
        }}
        placeholder={placeholder}
        aria-label={label}
        role="combobox"
        aria-expanded={options.length > 0}
        aria-controls="chat-suggestions"
        aria-autocomplete="list"
        aria-activedescendant={
          options.length
            ? `chat-suggestion-${active % options.length}`
            : undefined
        }
        autoComplete="off"
        className="h-10 w-full rounded-[10px] border border-line bg-raised px-3 text-fg outline-none transition-colors placeholder:text-fg3 focus:border-accent"
      />
    </form>
  );
}

export function Kbd({
  children,
  tip,
}: {
  children: React.ReactNode;
  tip?: string;
}) {
  return (
    <kbd
      title={tip}
      className="mr-1 ml-2 cursor-help rounded-[4px] border border-line bg-card px-1 font-sans text-[11px] text-fg2 first:ml-0"
    >
      {children}
    </kbd>
  );
}

function Message({ m, grouped }: { m: Doc<"messages">; grouped: boolean }) {
  const { chatTimes } = useSettings();
  return (
    <div
      className={`rounded-[10px] px-2 ${grouped ? "" : "mt-2 first:mt-0"} ${m.toDm || m.selfOnly || m.toUserId ? "bg-raised/60 py-2" : ""}`}
    >
      {!grouped && (
        <div className="flex h-5 items-center gap-2 text-[13px]">
          <span
            className="size-2 shrink-0 rounded-full"
            style={{ background: m.color }}
          />
          <span className="font-medium">{m.name}</span>
          {chatTimes && (
            <time
              className="text-[12px] text-fg3 tabular-nums"
              dateTime={new Date(m._creationTime).toISOString()}
            >
              {new Date(m._creationTime).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </time>
          )}
          {(m.toDm || m.selfOnly || m.toUserId) && (
            <span className="flex items-center gap-1 text-[12px] text-fg3">
              <EyeOff size={12} strokeWidth={1.5} />
              {m.toUserId
                ? `to ${m.toName}`
                : m.selfOnly
                  ? "secret roll"
                  : m.gmOnly
                    ? "GM roll"
                    : "to DM"}
            </span>
          )}
        </div>
      )}
      {m.roll ? (
        <RollCard roll={m.roll} label={m.text} />
      ) : (
        <p className="pl-4 break-words text-fg2">{m.text}</p>
      )}
    </div>
  );
}

// The rich moment of the screen: each die drawn as a face, the total set large.
export function RollCard({
  roll,
  label,
}: {
  roll: NonNullable<Doc<"messages">["roll"]>;
  label: string;
}) {
  // Advantage / disadvantage: the first d20 group holds both dice; the other one is dropped.
  const advAt = roll.keep
    ? roll.dice.findIndex((d) => d.sides === 20 && d.results.length === 2)
    : -1;
  const dropped = (i: number, j: number) => {
    if (i !== advAt) return false;
    const [a, b] = roll.dice[i].results;
    const keepFirst = roll.keep === "high" ? a >= b : a <= b;
    return j === (keepFirst ? 1 : 0);
  };
  const d20s = roll.dice.flatMap((d, i) =>
    d.sides === 20 ? d.results.filter((_, j) => !dropped(i, j)) : [],
  );
  const crit = d20s.length === 1 && d20s[0] === 20;
  const fumble = d20s.length === 1 && d20s[0] === 1;
  return (
    <div className="mt-1 ml-4 flex items-center gap-3 rounded-[10px] border border-line bg-card p-3">
      <div className="min-w-0 flex-1">
        <p className="text-[12px] text-fg3">
          {label ? `${label} · ` : ""}
          <span className="tabular-nums">{roll.expr}</span>
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-1 gap-y-1 text-[15px] text-fg2 tabular-nums">
          {roll.dice.map((d, i) => (
            <span key={i} className="contents">
              {(i > 0 || d.sign < 0) && (
                <span className="px-0.5">{d.sign < 0 ? "−" : "+"}</span>
              )}
              <span>(</span>
              {d.results.map((r, j) => (
                <span key={j} className="contents">
                  {j > 0 && (
                    <span className="text-fg3">{i === advAt ? "/" : "+"}</span>
                  )}
                  {dropped(i, j) ? (
                    <span className="opacity-35" title="Dropped">
                      <DieFace sides={d.sides} value={r} />
                    </span>
                  ) : (
                    <DieFace sides={d.sides} value={r} />
                  )}
                </span>
              ))}
              <span>)</span>
            </span>
          ))}
          {roll.modifier !== 0 && (
            <span className="pl-0.5">
              {roll.modifier > 0 ? "+" : "−"}
              {Math.abs(roll.modifier)}
            </span>
          )}
        </div>
      </div>
      <div className="text-right">
        <p
          className={`text-[32px] leading-none font-medium tabular-nums ${crit ? "text-pos" : fumble ? "text-neg" : ""}`}
        >
          {roll.total}
        </p>
        {(crit || fumble) && (
          <p className="mt-1 text-[12px] text-fg3">
            {crit ? "Natural 20" : "Natural 1"}
          </p>
        )}
      </div>
    </div>
  );
}

// d20 line drawing (32×32), used behind every rolled number whatever the die.
const D20_PATH =
  "M16 2 28 9v14l-12 7-12-7V9z M16 8l8 14H8z M16 2v6 M4 9l12-1 12 1 M4 9l4 13 M28 9l-4 13 M4 23l4-1 M28 23l-4-1 M16 30l-8-8 M16 30l8-8";

// Signature detail: every rolled number sits on a d20 line drawing; any die's top face glows green, a 1 red.
function DieFace({ sides, value }: { sides: number; value: number }) {
  const max = value === sides;
  const fumble = value === 1;
  const nat = max || fumble;
  const tone = max ? "text-pos" : fumble ? "text-neg" : "text-fg";
  return (
    <span
      className={`relative grid size-9 place-items-center text-[15px] font-semibold tabular-nums ${tone}`}
      title={`d${sides}`}
    >
      <svg
        viewBox="0 0 32 32"
        className={`absolute inset-0 ${nat ? "" : "text-accent"}`}
        aria-hidden
      >
        <path
          d={D20_PATH}
          fill="none"
          stroke="currentColor"
          strokeWidth={1}
          strokeLinejoin="round"
          strokeOpacity={nat ? 0.9 : 0.45}
        />
      </svg>
      <span className="relative [text-shadow:0_0_4px_var(--color-card),0_0_2px_var(--color-card)]">
        {value}
      </span>
    </span>
  );
}
