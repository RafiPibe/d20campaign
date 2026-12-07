import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import type { Id } from "../convex/_generated/dataModel";
import { api } from "../convex/_generated/api";
import { errorText } from "./errors";
import { setSettings, useSettings } from "./settings";
import { Button, Field } from "./ui";

const TOGGLES: { key: "dice3d" | "diceSound" | "chatSound" | "lowFx" | "grid"; label: string; hint: string }[] = [
  { key: "dice3d", label: "3D dice", hint: "Dice tumble on the map before results show in chat" },
  { key: "diceSound", label: "Dice sound", hint: "Play a shake-and-roll sound whenever anyone rolls" },
  { key: "chatSound", label: "Chat sound", hint: "Ping when a message arrives or a roll lands" },
  { key: "lowFx", label: "Reduce effects", hint: "No blur, shadows or animations. Easier on older laptops" },
  { key: "grid", label: "Grid lines", hint: "Show the square grid over the map" },
];

type CampaignInfo = { id: Id<"campaigns">; name: string; isDm: boolean };

export function SettingsPanel({ campaign, onDeleted }: { campaign: CampaignInfo; onDeleted: () => void }) {
  const settings = useSettings();
  const me = useQuery(api.users.me);
  const setName = useMutation(api.users.setName);
  const [name, setValue] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4">
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setStatus(null);
          setName({ name: name ?? me?.name ?? "" }).then(
            () => setStatus("Saved"),
            (err) => setStatus(errorText(err)),
          );
        }}
      >
        <h2 className="font-medium">Your name</h2>
        <Field label="Username, shown to other players">
          <input value={name ?? me?.name ?? ""} maxLength={24} onChange={(e) => setValue(e.target.value)} required />
        </Field>
        <div className="flex items-center gap-3">
          <Button type="submit" size="sm">Save name</Button>
          {status && <span className="text-[13px] text-fg2">{status}</span>}
        </div>
      </form>

      <section className="flex flex-col gap-1">
        <h2 className="mb-2 font-medium">Display</h2>
        <div className="mb-2 grid grid-cols-2 gap-1 rounded-[10px] border border-line bg-deep p-1" role="radiogroup" aria-label="Theme">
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
        {TOGGLES.map((t) => (
          <label key={t.key} className="flex cursor-pointer items-start gap-3 rounded-[10px] p-2 hover:bg-raised">
            <input
              type="checkbox"
              role="switch"
              className="mt-0.5 size-4 accent-[var(--color-accent)]"
              checked={settings[t.key]}
              onChange={(e) => setSettings({ [t.key]: e.target.checked })}
            />
            <span>
              <span className="block text-[14px]">{t.label}</span>
              <span className="block text-[12px] text-fg3">{t.hint}</span>
            </span>
          </label>
        ))}
        <label className="mt-2 flex flex-col gap-2 rounded-[10px] p-2">
          <span className="flex items-baseline justify-between text-[14px]">
            HUD scale
            <span className="text-[13px] text-fg2 tabular-nums">{Math.round(settings.hudScale * 100)}%</span>
          </span>
          <input
            type="range"
            min={0.5}
            max={1.5}
            step={0.05}
            value={settings.hudScale}
            onChange={(e) => setSettings({ hudScale: Number(e.target.value) })}
            className="accent-[var(--color-accent)]"
          />
          <span className="text-[12px] text-fg3">Size of the sidebar, tools and panels. The map keeps its own zoom</span>
        </label>
        <p className="mt-2 px-2 text-[12px] text-fg3">Saved in this browser only</p>
      </section>

      <section className="flex flex-col gap-2 border-t border-line pt-6">
        <h2 className="font-medium">Credits</h2>
        <p className="text-[13px] text-fg2">
          Status marker icons by Lorc, Delapouite, Skoll, Felbrigg, Sbed and Carl Olsen from{" "}
          <a href="https://game-icons.net" target="_blank" rel="noreferrer" className="text-fg underline underline-offset-2 hover:text-accent">
            game-icons.net
          </a>
          , licensed CC BY 3.0
        </p>
      </section>

      {campaign.isDm && <DeleteCampaign campaign={campaign} onDeleted={onDeleted} />}
    </div>
  );
}

// Two steps: reveal the warning, then type the campaign's name to unlock the final button.
// The server checks the name too.
function DeleteCampaign({ campaign, onDeleted }: { campaign: CampaignInfo; onDeleted: () => void }) {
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
        <Button variant="danger" size="sm" className="self-start border border-neg/40" onClick={() => setOpen(true)}>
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
            remove({ campaignId: campaign.id, confirmName: typed }).then(onDeleted, (err) => {
              setError(errorText(err));
              setBusy(false);
            });
          }}
        >
          <p className="text-[13px] text-fg2">
            This deletes <span className="font-medium text-fg">{campaign.name}</span> for everyone: the map, images, tokens,
            characters and the whole chat. Players lose access. It can't be undone.
          </p>
          <Field label={`Type "${campaign.name}" to confirm`}>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoFocus />
          </Field>
          {error && <p className="text-[13px] text-neg">{error}</p>}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={!matches || busy} className="bg-neg text-white hover:opacity-90">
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
