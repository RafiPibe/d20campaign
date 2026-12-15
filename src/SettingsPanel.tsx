import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { ChevronDown, Trash2 } from "lucide-react";
import type { Id } from "../convex/_generated/dataModel";
import { api } from "../convex/_generated/api";
import { errorText } from "./errors";
import {
  DICE_COLORS,
  setSettings,
  useSettings,
  type Settings,
} from "./settings";
import { Button, Field } from "./ui";

type Bool = {
  [K in keyof Settings]: Settings[K] extends boolean ? K : never;
}[keyof Settings];

const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";
const SHORTCUTS: [string[], string][] = [
  [[mod, "V"], "Select"],
  [[mod, "P"], "Pan"],
  [[mod, "F"], "Draw"],
  [[mod, "T"], "Text"],
  [[mod, "M"], "Measure"],
  [["Space"], "Hold to pan while using any tool"],
  [["Right drag"], "Pan the map"],
  [["Scroll"], "Zoom"],
  [["Shift", "Click"], "Add or remove a token from the selection"],
  [["Delete"], "Remove the selected tokens and drawings"],
  [["Esc"], "Clear the selection, close a window"],
  [["Shift"], "While rotating a token, snap to 15°"],
  [["Right click"], "While dragging a token or measuring, add a waypoint"],
  [["Enter"], "Place text; Shift+Enter for a new line"],
];

export function Toggle({
  k,
  label,
  hint,
}: {
  k: Bool;
  label: string;
  hint: string;
}) {
  const settings = useSettings();
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-[10px] p-2 hover:bg-raised">
      <input
        type="checkbox"
        role="switch"
        className="mt-0.5 size-4 accent-[var(--color-accent)]"
        checked={settings[k]}
        onChange={(e) => setSettings({ [k]: e.target.checked })}
      />
      <span>
        <span className="block text-[14px]">{label}</span>
        <span className="block text-[12px] text-fg3">{hint}</span>
      </span>
    </label>
  );
}

function Slider({
  label,
  value,
  shown,
  hint,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  shown: string;
  hint?: string;
  min: number;
  max: number;
  step: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className="flex flex-col gap-2 rounded-[10px] p-2">
      <span className="flex items-baseline justify-between text-[14px]">
        {label}
        <span className="text-[13px] text-fg2 tabular-nums">{shown}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="accent-[var(--color-accent)]"
      />
      {hint && <span className="text-[12px] text-fg3">{hint}</span>}
    </label>
  );
}

// A collapsible group, like a drawer: the header toggles it; open ones are remembered.
function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  const { settingsOpen } = useSettings();
  const open = settingsOpen.includes(id);
  return (
    <section className="overflow-hidden rounded-[12px] border border-line bg-card">
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`settings-${id}`}
          onClick={() =>
            setSettings({
              settingsOpen: open
                ? settingsOpen.filter((x) => x !== id)
                : [...settingsOpen, id],
            })
          }
          className={`flex h-12 w-full items-center justify-between px-4 text-left text-[14px] font-medium transition-colors hover:bg-raised ${open ? "border-b border-line" : ""}`}
        >
          {title}
          <ChevronDown
            size={16}
            strokeWidth={1.5}
            className={`text-fg3 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      </h2>
      {open && (
        <div id={`settings-${id}`} className="flex flex-col gap-1 p-2">
          {children}
        </div>
      )}
    </section>
  );
}

type CampaignInfo = { id: Id<"campaigns">; name: string; isDm: boolean };

export function SettingsPanel({
  campaign,
  onDeleted,
}: {
  campaign: CampaignInfo;
  onDeleted: () => void;
}) {
  const settings = useSettings();
  const me = useQuery(api.users.me);
  const setName = useMutation(api.users.setName);
  const [name, setValue] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex flex-col gap-2 p-4">
        <Section id="display" title="Personalisation and display">
          <form
            className="mb-2 flex flex-col gap-3 p-2"
            onSubmit={(e) => {
              e.preventDefault();
              setStatus(null);
              setName({ name: name ?? me?.name ?? "" }).then(
                () => setStatus("Saved"),
                (err) => setStatus(errorText(err)),
              );
            }}
          >
            <Field label="Your name, shown to other players">
              <input
                value={name ?? me?.name ?? ""}
                maxLength={24}
                onChange={(e) => setValue(e.target.value)}
                required
              />
            </Field>
            <div className="flex items-center gap-3">
              <Button type="submit" size="sm">
                Save name
              </Button>
              {status && <span className="text-[13px] text-fg2">{status}</span>}
            </div>
            <p className="text-[12px] text-fg3">
              Your colour: click your name at the bottom of the map
            </p>
          </form>
          <div
            className="mb-2 grid grid-cols-2 gap-1 rounded-[10px] border border-line bg-deep p-1"
            role="radiogroup"
            aria-label="Theme"
          >
            {(["dark", "light"] as const).map((t) => (
              <button
                key={t}
                role="radio"
                aria-checked={settings.theme === t}
                onClick={() => setSettings({ theme: t })}
                className={`h-8 rounded-[6px] text-[13px] capitalize transition-colors ${settings.theme === t ? "bg-raised text-fg" : "text-fg3 hover:text-fg"}`}
              >
                {t}
              </button>
            ))}
          </div>
          <Slider
            label="HUD scale"
            value={settings.hudScale}
            shown={`${Math.round(settings.hudScale * 100)}%`}
            hint="Size of the sidebar, tools and panels. The map keeps its own zoom"
            min={0.5}
            max={1.5}
            step={0.05}
            onChange={(hudScale) => setSettings({ hudScale })}
          />
          <Slider
            label="Grid strength"
            value={settings.gridStrength}
            shown={`${Math.round(settings.gridStrength * 100)}%`}
            hint="How dark the grid lines are. The DM turns the grid on or off per scene"
            min={0.04}
            max={0.4}
            step={0.02}
            onChange={(gridStrength) => setSettings({ gridStrength })}
          />
          <Toggle
            k="showNames"
            label="Always show token names"
            hint="Names under every token, not only on hover"
          />
          <Toggle
            k="compactPlayers"
            label="Compact player list"
            hint="One pill with everyone's colour and how many are online; tap it for the list. Phones always use it"
          />
        </Section>

        <Section id="access" title="Accessibility">
          <Toggle
            k="reduceMotion"
            label="Reduce motion"
            hint="No sliding or fading. 3D dice are skipped; pings still show"
          />
          <Toggle
            k="highContrast"
            label="High contrast"
            hint="Stronger borders and brighter secondary text"
          />
        </Section>

        <Section id="graphics" title="Graphics">
          <Toggle
            k="lowFx"
            label="Reduce effects"
            hint="No blur or shadows, fewer effect particles. Easier on older laptops"
          />
          <Toggle
            k="fxShow"
            label="Spell effects"
            hint="Show breath, beams, bursts and the rest when anyone casts them"
          />
        </Section>

        <Section id="audio" title="Audio">
          <Slider
            label="Volume"
            value={settings.volume}
            shown={
              settings.volume
                ? `${Math.round(settings.volume * 100)}%`
                : "Muted"
            }
            min={0}
            max={1}
            step={0.05}
            onChange={(volume) => setSettings({ volume })}
          />
          <Toggle
            k="diceSound"
            label="Dice sound"
            hint="A shake-and-roll sound whenever anyone rolls"
          />
          <Toggle
            k="chatSound"
            label="Chat sound"
            hint="A ping when a message arrives or a roll lands"
          />
        </Section>

        <Section id="chat" title="Text chat">
          <Slider
            label="Text size"
            value={settings.chatSize}
            shown={`${settings.chatSize}px`}
            min={12}
            max={20}
            step={1}
            onChange={(chatSize) => setSettings({ chatSize })}
          />
          <Toggle
            k="chatTimes"
            label="Timestamps"
            hint="Show the time next to each message"
          />
        </Section>

        <Section id="dice" title="Dice">
          <Toggle
            k="dice3d"
            label="3D dice"
            hint="Dice tumble on the map before results show in chat"
          />
          <Toggle
            k="autoDamage"
            label="Auto-roll damage"
            hint="Rolling a weapon from your sheet rolls its damage right after the attack. Off: chat offers the damage roll"
          />
          <div className="flex flex-col gap-2 p-2">
            <span className="text-[14px]">Dice colour</span>
            <div
              className="flex flex-wrap gap-2"
              role="radiogroup"
              aria-label="Dice colour"
            >
              {(Object.keys(DICE_COLORS) as (keyof typeof DICE_COLORS)[]).map(
                (c) => (
                  <button
                    key={c}
                    role="radio"
                    aria-checked={settings.diceColor === c}
                    aria-label={c}
                    title={c[0].toUpperCase() + c.slice(1)}
                    onClick={() => setSettings({ diceColor: c })}
                    className={`grid size-8 place-items-center rounded-[8px] border text-[12px] font-semibold ${settings.diceColor === c ? "outline-2 outline-offset-2 outline-accent" : ""} border-line-strong`}
                    style={{
                      background: DICE_COLORS[c].background,
                      color: DICE_COLORS[c].foreground,
                    }}
                  >
                    20
                  </button>
                ),
              )}
            </div>
            <span className="text-[12px] text-fg3">
              Only your screen. Applies from your next roll
            </span>
          </div>
        </Section>

        <Section id="keys" title="Keyboard shortcuts">
          <dl className="flex flex-col">
            {SHORTCUTS.map(([keys, what]) => (
              <div
                key={what}
                className="flex min-h-9 items-center justify-between gap-3 px-2 py-1 text-[13px]"
              >
                <dt className="text-fg2">{what}</dt>
                <dd className="flex shrink-0 gap-1">
                  {keys.map((k) => (
                    <kbd
                      key={k}
                      className="rounded-[4px] border border-line bg-card px-1.5 font-sans text-[12px] text-fg2"
                    >
                      {k}
                    </kbd>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
          <p className="px-2 text-[12px] text-fg3">
            Some browsers keep {mod}+T and {mod}+M for themselves
          </p>
        </Section>

        <Section id="credits" title="Credits">
          <p className="p-2 text-[13px] text-fg2">
            Status marker icons by Lorc, Delapouite, Skoll, Felbrigg, Sbed and
            Carl Olsen from{" "}
            <a
              href="https://game-icons.net"
              target="_blank"
              rel="noreferrer"
              className="text-fg underline underline-offset-2 hover:text-accent"
            >
              game-icons.net
            </a>
            , licensed CC BY 3.0
          </p>
          <p className="p-2 text-[13px] text-fg2">
            Spells come from the System Reference Document 5.2 (SRD 5.2) by
            Wizards of the Coast LLC, available at{" "}
            <a
              href="https://www.dndbeyond.com/srd"
              target="_blank"
              rel="noreferrer"
              className="text-fg underline underline-offset-2 hover:text-accent"
            >
              dndbeyond.com/srd
            </a>
            , licensed{" "}
            <a
              href="https://creativecommons.org/licenses/by/4.0/legalcode"
              target="_blank"
              rel="noreferrer"
              className="text-fg underline underline-offset-2 hover:text-accent"
            >
              CC BY 4.0
            </a>
            . Spell data is served by{" "}
            <a
              href="https://open5e.com"
              target="_blank"
              rel="noreferrer"
              className="text-fg underline underline-offset-2 hover:text-accent"
            >
              Open5e
            </a>
          </p>
        </Section>

        <p className="px-1 pt-2 text-[12px] text-fg3">
          Settings are saved in this browser only
        </p>

        {campaign.isDm && (
          <>
            <RenameCampaign key={campaign.name} campaign={campaign} />
            <DeleteCampaign campaign={campaign} onDeleted={onDeleted} />
          </>
        )}
      </div>
    </div>
  );
}

function RenameCampaign({ campaign }: { campaign: CampaignInfo }) {
  const rename = useMutation(api.campaigns.rename);
  const [draft, setDraft] = useState(campaign.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = draft.trim();
  const changed = trimmed.length > 0 && trimmed !== campaign.name;

  return (
    <form
      className="flex flex-col gap-3 border-t border-line pt-6"
      onSubmit={(e) => {
        e.preventDefault();
        if (!changed || busy) return;
        setBusy(true);
        setError(null);
        rename({ campaignId: campaign.id, name: draft })
          .catch((err) => setError(errorText(err)))
          .finally(() => setBusy(false));
      }}
    >
      <h2 className="font-medium">Campaign</h2>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Field label="Campaign name">
            <input
              value={draft}
              maxLength={60}
              disabled={busy}
              onChange={(e) => setDraft(e.target.value)}
            />
          </Field>
        </div>
        <Button type="submit" size="md" disabled={!changed || busy}>
          {busy ? "Saving" : "Save"}
        </Button>
      </div>
      {error && <p className="text-[13px] text-neg">{error}</p>}
    </form>
  );
}

// Two steps: reveal the warning, then type the campaign's name to unlock the final button.
// The server checks the name too.
function DeleteCampaign({
  campaign,
  onDeleted,
}: {
  campaign: CampaignInfo;
  onDeleted: () => void;
}) {
  const remove = useMutation(api.campaigns.remove);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const matches = typed.trim() === campaign.name;

  return (
    <section className="flex flex-col gap-3 border-t border-line pt-6">
      <h2 className="font-medium">Danger zone</h2>
      {!open ? (
        <Button
          variant="danger"
          size="sm"
          className="self-start border border-neg/40"
          onClick={() => setOpen(true)}
        >
          <Trash2 size={16} strokeWidth={1.5} />
          Delete campaign
        </Button>
      ) : (
        <form
          className="flex flex-col gap-3 rounded-[12px] border border-neg/40 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!matches) return;
            setBusy(true);
            setError(null);
            remove({ campaignId: campaign.id, confirmName: typed }).then(
              onDeleted,
              (err) => {
                setError(errorText(err));
                setBusy(false);
              },
            );
          }}
        >
          <p className="text-[13px] text-fg2">
            This deletes{" "}
            <span className="font-medium text-fg">{campaign.name}</span> for
            everyone: the map, images, tokens, characters and the whole chat.
            Players lose access. It can't be undone.
          </p>
          <Field label={`Type "${campaign.name}" to confirm`}>
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoFocus
            />
          </Field>
          {error && <p className="text-[13px] text-neg">{error}</p>}
          <div className="flex gap-2">
            <Button
              type="submit"
              size="sm"
              disabled={!matches || busy}
              className="bg-neg text-white hover:opacity-90"
            >
              {busy ? "Deleting" : "Delete forever"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setOpen(false);
                setTyped("");
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
