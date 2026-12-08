"use client";

import { useSound } from "@/lib/sound";
import ui from "@/data/ui.json";

// Labels not in Strapi's UI Labels yet: fall back until the fields exist there (gate.sfxLabel, gate.muteLabel, gate.unmuteLabel).
const gate = ui.gate as typeof ui.gate & { sfxLabel?: string; muteLabel?: string; unmuteLabel?: string };
const SFX = gate.sfxLabel ?? "SFX";
const MUTE = gate.muteLabel ?? "Mute";
const UNMUTE = gate.unmuteLabel ?? "Unmute";

/**
 * Toggle/Sound. Two jobs:
 * - the sound gate (`onChoose`): SOUND OFF / ON, two answers that set the SFX AND the reel / media together;
 * - everywhere else: SFX OFF / ON, the site's own sounds only (UI, rooms). The reel and the films have their own
 *   MUTE / UNMUTE (MuteToggle below).
 * It takes its type and colour from the `chip` around it (globals.css), on desktop as on the phone.
 * The current word is solid, the other dimmed; flipping rolls the solid copy up through a clipped cell.
 * The bars bounce while sound is on and rest as short stubs when it is off. `meter={false}` drops them (the sound
 * gate). `stacked` (the sound gate): SOUND on its own line, OFF / ON centred 4 under it.
 */
export function SoundToggle({ meter = true, stacked = false, onChoose }: { meter?: boolean; stacked?: boolean; onChoose?: (on: boolean) => void }) {
  const s = useSound();
  const on = s.unlocked && !s.muted;

  if (onChoose) {
    const choose = (want: boolean) => {
      s.setMuted(!want); // a click on ON is the gesture that unlocks audio
      s.setMediaMuted(!want);
      onChoose(want);
    };
    return (
      <div data-sound-toggle className={`flex items-center uppercase ${stacked ? "flex-col gap-1" : "gap-[0.25em]"}`}>
        <span>{ui.gate.soundLabel}</span>
        <span className="flex items-center gap-[0.25em]">
          <button type="button" aria-label={ui.gate.skipAria} onClick={() => choose(false)} className="cursor-pointer uppercase">
            <Word text={ui.gate.offLabel} active={!on} />
          </button>
          <span className="opacity-35">/</span>
          <button type="button" aria-label={ui.gate.onAria} onClick={() => choose(true)} className="cursor-pointer uppercase">
            <Word text={ui.gate.onLabel} active={on} />
          </button>
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      aria-label={`${SFX} ${on ? ui.gate.offLabel : ui.gate.onLabel}`}
      aria-pressed={on}
      data-sound-toggle
      onClick={() => s.toggle()}
      className={`group flex cursor-pointer items-center uppercase ${stacked ? "flex-col gap-1" : "gap-[0.25em]"}`}
    >
      <span>{SFX}</span>
      <span className="flex items-center gap-[0.25em]">
        <Word text={ui.gate.offLabel} active={!on} />
        <span className="opacity-35">/</span>
        <Word text={ui.gate.onLabel} active={on} />
      </span>
      {meter && <Meter on={on} />}
    </button>
  );
}

/**
 * Toggle/Mute: one word, MUTE while the sound plays, UNMUTE while it is silent, rolling into the other on click,
 * with the same three-bar meter as SFX (bouncing = you hear it). Controlled: the player passes its film's state;
 * without props it drives the site's reel / media bus (home).
 */
export function MuteToggle({ muted, onToggle }: { muted?: boolean; onToggle?: () => void }) {
  const s = useSound();
  const isMuted = muted ?? (!s.unlocked || s.mediaMuted);
  const toggle = onToggle ?? (() => s.toggleMedia());
  return (
    <button
      type="button"
      aria-pressed={isMuted}
      data-sound-toggle
      onClick={toggle}
      className="flex cursor-pointer items-center gap-[0.25em] uppercase"
    >
      {/* Both words share one cell, sized by the longer, so the chip never changes width. */}
      <span className="relative grid overflow-y-clip">
        <Roll text={MUTE} shown={!isMuted} from="up" />
        <Roll text={UNMUTE} shown={isMuted} from="down" />
      </span>
      <Meter on={!isMuted} />
    </button>
  );
}

function Roll({ text, shown, from }: { text: string; shown: boolean; from: "up" | "down" }) {
  const away = from === "up" ? "-translate-y-full" : "translate-y-full";
  return (
    <span
      aria-hidden={!shown}
      className={`col-start-1 row-start-1 block text-left transition-transform duration-500 ease-[cubic-bezier(0.04,0.69,0.31,0.98)] ${shown ? "translate-y-0" : away}`}
    >
      {text}
    </span>
  );
}

function Meter({ on }: { on: boolean }) {
  return (
    <span data-on={on} className="sound-meter ml-[0.25em] flex h-[0.7em] items-end gap-[0.12em]" aria-hidden>
      <span />
      <span />
      <span />
    </span>
  );
}

/** One word, two layers in a clipped cell: the dimmed copy leaves upwards as the solid one rises in from below. */
function Word({ text, active }: { text: string; active: boolean }) {
  const roll = "block transition-transform duration-500 ease-[cubic-bezier(0.04,0.69,0.31,0.98)]";
  return (
    <span className="relative block overflow-y-clip">
      <span className={`${roll} opacity-35 ${active ? "-translate-y-full" : "translate-y-0"}`}>{text}</span>
      <span className={`${roll} absolute inset-x-0 bottom-0 ${active ? "translate-y-0" : "translate-y-full"}`}>{text}</span>
    </span>
  );
}
