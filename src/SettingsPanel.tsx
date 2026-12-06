import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../convex/_generated/api";
import { errorText } from "./errors";
import { setSettings, useSettings, type Settings } from "./settings";
import { Button, Field } from "./ui";

const TOGGLES: { key: keyof Settings; label: string; hint: string }[] = [
  { key: "dice3d", label: "3D dice", hint: "Dice tumble on the map before results show in chat" },
  { key: "lowFx", label: "Reduce effects", hint: "No blur, shadows or animations. Easier on older laptops" },
  { key: "grid", label: "Grid lines", hint: "Show the square grid over the map" },
];

export function SettingsPanel() {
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
        <p className="mt-2 px-2 text-[12px] text-fg3">Saved in this browser only</p>
      </section>
    </div>
  );
}
