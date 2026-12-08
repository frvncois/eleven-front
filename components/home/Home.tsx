"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import home from "@/data/home.json";
import { logoSound, sound } from "@/lib/sound";
import { NavBar } from "@/components/shell/NavBar";
import { NavSub } from "@/components/shell/NavSub";
import { PacificClock } from "./PacificClock";
import { useDockToggle } from "@/components/mobile/dock";
import { gateSeen, setGateSeen, subscribeGate } from "@/lib/gate";
import { usePhone } from "@/lib/device";
import { FlossLogo } from "@/components/shell/FlossLogo";
import { HomeReel } from "./HomeReel";
import { GATE_EXIT, GateLoader } from "./GateLoader";
import ui from "@/data/ui.json";


// Phone: no big ELEVEN on the home; the nav's wordmark is the logo, the reel has the screen.

const enterHome = () => setGateSeen(true); // stable, so the loader never restarts on a re-render

// A portrait screen (phones, tablets held upright) gets Eleven's 9:16 cut; a landscape phone stage (a tablet on its
// side, a narrow desktop window) keeps the 16:9 reel, which the 9:16 one would only crop.
const PORTRAIT = "(orientation: portrait)";
const subscribePortrait = (cb: () => void) => {
  const m = window.matchMedia(PORTRAIT);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const isPortrait = () => window.matchMedia(PORTRAIT).matches;

/**
 * The gate (GateLoader) is a grey panel over the playing
 * reel on both devices: it counts "one" … "ten", one word at a time, then swings up like the Mixers wedge; sound is
 * chosen with the toggle on it. Once per visit (session), and again whenever the logo takes you home.
 */
export function Home() {
  const phone = usePhone();
  const portrait = useSyncExternalStore(subscribePortrait, isPortrait, () => true);
  // Seen earlier in this visit (nav link back home, or a reload): no gate. The floss logo reopens it.
  const gate = !useSyncExternalStore(subscribeGate, () => gateSeen(), () => false);
  // The reel just loops: no pause control on the home, desktop or phone.
  // Phone: the studio clock takes the top-right corner, on the middle line a chip would have.
  useDockToggle(
    phone ? (
      <span className="flex h-6 items-center">
        <PacificClock />
      </span>
    ) : null,
    true,
  );

  // The reel plays on its own; a click on it pauses it and another resumes, the Longform player's gesture
  // (cursor tag "pause" / "play", components/mixers/Player). Not while the gate is up.
  const [paused, setPaused] = useState(false);

  // The gate always starts silent, even if sound was on earlier in the visit:
  // the visitor turns it on here, deliberately.
  useEffect(() => {
    if (gate) {
      sound.setMuted(true);
      sound.setMediaMuted(true);
    }
  }, [gate]);

  return (
    <main className="relative h-(--vh) min-h-[700px] overflow-hidden bg-ink phone:min-h-0">
      {/* Phone held upright: Eleven's own 9:16 cut, so nothing is cropped away. */}
      {phone && portrait ? (
        <HomeReel key="phone" src={home.reel.phone.src} poster={home.reel.phone.poster} paused={paused} />
      ) : (
        <HomeReel key="desktop" src={home.reel.src} poster={home.reel.poster} paused={paused} />
      )}

      {/* Click the reel to pause / play, as in the Longform player. Under the nav, the floss and the gate. */}
      <button
        type="button"
        aria-label={paused ? ui.player.play : ui.player.pause}
        data-cursor={gate ? undefined : paused ? ui.cursors.play : "pause"}
        onClick={() => setPaused((p) => !p)}
        disabled={gate}
        className="absolute inset-0 cursor-default disabled:pointer-events-none"
      />

      <AnimatePresence>
        {!gate && (
          // In as the gate's panel swings up out of the way.
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2, delay: GATE_EXIT }}
          >
            <NavBar tone="light" />
            {/* The studio clock, then MUTE / UNMUTE for the reel, then SFX. */}
            <NavSub wordmark={false} tone="light" toggles={<PacificClock />} bareToggles media />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Desktop: the floss logo, the same as on every page (Nav/Sub spot, dimmed over the reel), in with the nav
          (under the gate it would peek out below the panel's edge). Here it brings the sound gate back; on the other
          pages it just goes home. */}
      {!phone && (
        <motion.button
          type="button"
          aria-label={ui.regions.homeGateAria}
          // Its own click sound (Site Settings → logo → clickSound) in place of ClickSound's kit click; the kit's when empty.
          data-sound="off"
          onClick={() => {
            sound.cue("click", logoSound().click);
            setGateSeen(false);
          }}
          disabled={gate}
          className="absolute bottom-4 left-margin z-10 block cursor-pointer transition-transform duration-400 ease-[cubic-bezier(0.34,1.4,0.64,1)] active:scale-90 disabled:pointer-events-none"
          initial={false}
          animate={{ opacity: gate ? 0 : 1 }}
          transition={{ duration: 0.4, delay: gate ? 0 : GATE_EXIT }}
        >
          <FlossLogo tone="light" />
        </motion.button>
      )}

      <AnimatePresence>
        {/* The reel blurs behind the gate like the page behind the Mixers wedge: 10 px, no
            colour; it clears as the panel swings up. */}
        {gate && (
          <motion.div
            key="gate-blur"
            aria-hidden
            className="pointer-events-none absolute inset-0 z-[15] backdrop-blur-[10px]"
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.7, ease: [0.4, 0, 0.2, 1] } }}
          />
        )}
        {gate && <GateLoader key="gate-loader" onDone={enterHome} phone={phone} />}
      </AnimatePresence>

    </main>
  );
}
