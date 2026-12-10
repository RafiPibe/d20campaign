import { useEffect, useRef } from "react";
import type DiceBox from "@3d-dice/dice-box-threejs";
import type { Doc } from "../convex/_generated/dataModel";
import { notation } from "./rolls";
import { DICE_COLORS, getSettings } from "./settings";

type Message = Doc<"messages">;

const CONFIG = {
  theme_customColorset: {
    name: "d20candle",
    // Ivory dice with ink numbers: they read on the dark grid and on busy map art.
    foreground: "#1c1a18",
    background: "#e9dfcc",
    outline: "none",
    texture: "none",
    material: "plastic",
  },
  theme_surface: "green-felt", // only picks sound files; sounds are off
  shadows: true,
  light_intensity: 0.9,
  gravity_multiplier: 400,
  baseScale: 100,
  strength: 1.2,
};

export function DiceTray({
  message,
  onDone,
  options,
}: {
  // Overrides for a small field, e.g. smaller dice so they stay in view.
  options?: Partial<typeof CONFIG>;
  // The homepage rolls locally, so it passes the few message fields this uses.
  message: (Pick<Message, "name" | "text" | "roll"> & { _id: string }) | null;
  onDone: () => void;
}) {
  const box = useRef<Promise<DiceBox> | null>(null);
  const played = useRef<string | null>(null);
  const madeColor = useRef<string | null>(null);

  useEffect(() => {
    if (!message || played.current === message._id) return;
    played.current = message._id;
    // Hidden tabs pause animation frames and reduced motion asks for none: show the card at once.
    const s = getSettings();
    if (
      document.hidden ||
      !s.dice3d ||
      s.reduceMotion ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return onDone();
    const finish = () => {
      clearTimeout(safety);
      if (played.current === message._id) onDone();
    };
    const safety = setTimeout(finish, 8000);
    // A new dice colour needs a fresh dice box; the old one's canvas goes with it.
    if (madeColor.current !== s.diceColor) {
      box.current = null;
      document.getElementById("dice-tray")?.replaceChildren();
      madeColor.current = s.diceColor;
    }
    box.current ??= import("@3d-dice/dice-box-threejs").then(
      async ({ default: Box }) => {
        const b = new Box("#dice-tray", {
          ...CONFIG,
          ...options,
          theme_customColorset: {
            ...CONFIG.theme_customColorset,
            ...DICE_COLORS[s.diceColor],
          },
          shadows: !s.lowFx,
        });
        await b.initialize();
        return b;
      },
    );
    void box.current
      .then((b) => b.roll(notation(message.roll!)!))
      .catch(() => {})
      .then(finish);
  }, [message, onDone, options]);

  // Clear the settled dice a moment after the last roll.
  useEffect(() => {
    if (message) return;
    const t = setTimeout(
      () => void box.current?.then((b) => b.clearDice()),
      2500,
    );
    return () => clearTimeout(t);
  }, [message]);

  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      <div id="dice-tray" className="absolute inset-0 [&>canvas]:size-full" />
      {message && (
        <p className="absolute top-3 left-1/2 -translate-x-1/2 rounded-[8px] border border-line bg-card/90 px-3 py-1 text-[13px] text-fg2 backdrop-blur-sm">
          {message.name && `${message.name} rolls `}
          {message.text || message.roll!.expr}
        </p>
      )}
    </div>
  );
}
