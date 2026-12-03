"use client";

import Link from "next/link";
import { MuteToggle, SoundToggle } from "./SoundToggle";
import { FlossLogo } from "./FlossLogo";
import { usePhone } from "@/lib/device";
import { logoSound, sound } from "@/lib/sound";
import ui from "@/data/ui.json";

/**
 * Nav/Sub: the floss logo bottom-left, rising from the bar,
 * page toggles + the sound toggle bottom-right. On dark pages
 * (tone "light") the floss is dimmed so it reads. Hover plays the floss animation
 * (FlossLogo); press squeezes it.
 */
export function NavSub({ toggles, bareToggles = false, wordmark = true, tone = "dark", media = false }: { toggles?: React.ReactNode; bareToggles?: boolean; wordmark?: boolean; tone?: "dark" | "light"; media?: boolean }) {
  // Phone: the dock (components/mobile/PhoneShell) carries the floss and the sound toggle.
  if (usePhone()) return null;
  return (
    <>
      {wordmark && (
      <Link
        href={"/"}
        aria-label={ui.regions.homeAria}
        // A link gets the page sweep, not a click; the logo's own click sound (Site Settings → logo) plays on top when there is one.
        onClick={() => {
          const click = logoSound().click;
          if (click) sound.cue("click", click);
        }}
        className="fixed bottom-4 left-margin z-50 block transition-transform duration-400 ease-[cubic-bezier(0.34,1.4,0.64,1)] active:scale-90"
      >
        <FlossLogo tone={tone} />
      </Link>
      )}
      {/* The page toggle and SOUND, each in a grey chip like the phone dock. `bareToggles`: a toggle that is
          its own chip (the butterfly on Legal) sits without the grey one around it. */}
      <div className="fixed right-margin bottom-4 z-50 flex items-center justify-end gap-2">
        {toggles && (bareToggles ? toggles : <div className="chip">{toggles}</div>)}
        {/* `media`: a page that plays sound of its own (the home reel) gets MUTE / UNMUTE for it, next to SFX. */}
        {media && (
          <div className="chip">
            <MuteToggle />
          </div>
        )}
        <div className="chip">
          <SoundToggle />
        </div>
      </div>
    </>
  );
}
