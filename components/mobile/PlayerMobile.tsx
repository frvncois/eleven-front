"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import VimeoPlayer from "@vimeo/player";
import type { Project } from "@/lib/content";
import { sound } from "@/lib/sound";
import { EASE_SWEEP, PHONE_MOTION } from "@/lib/motion";
import { MuteToggle } from "@/components/shell/SoundToggle";
import { Scrub, captionOf, creditsOf, embedUrl } from "@/components/mixers/Player";
import site from "@/data/site.json";
import { useDockCovered } from "./dock";
import { useDialogFocus } from "@/lib/dialog-focus";

type Props = {
  films: Project[];
  index: number | null;
  onIndex: (i: number) => void;
  onClose: () => void;
  /** Longform: the film's description sits above the credits (Player/Info Panel Description). */
  longform?: boolean;
};

const SWIPE = 48;
// The film band: 16:9 across the stage, its middle a little above the screen's so the controls fit under it (on the
// 390 phone: 219.375 tall, top at the middle − 170). On a wide stage (tablet) the band stops growing where it would
// crowd the controls, and sits centred.
const BAND = {
  "--film-w": "min(var(--stage-w), calc((var(--vh) - 260px) * 16 / 9))",
  "--film-h": "calc(var(--film-w) * 9 / 16)",
} as React.CSSProperties;
const FILM_W = "var(--film-w)";
const FILM_H = "var(--film-h)";
const FILM_LEFT = "calc((var(--stage-w) - var(--film-w)) / 2)";
const FILM_TOP = "calc(var(--vh) / 2 - 170px + (219.375px - var(--film-h)) / 2)";
/** A phone on its side: the film takes the whole screen. Tablets and narrow windows keep the band and the controls. */
const isLandscape = () => window.innerWidth > window.innerHeight && window.innerHeight < 500;

/** A 16 × 16 grey square tag with a mini icon (10 × 10 glyph), inside a 32 px tap area. */
function Tag({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="-m-2 flex cursor-pointer p-2">
      <span className="flex size-4 items-center justify-center bg-neutral-200 text-neutral-1000">
        <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden>
          {children}
        </svg>
      </span>
    </button>
  );
}

// The chip system (square, neutral/200, black, Mobile/Nav caps, 34 tall), the same as the nav's.
const CHIP = "chip cursor-pointer";

/**
 * The player on a phone.
 * Portrait, kept lean and in the site's chip language: the film is a 16:9 band a little above the
 * middle; top left the caption every project has, client and title in grey chips; under the film one quiet line:
 * 16 × 16 grey tags with mini icons (previous, pause / play, next), the scrub, the time, a fullscreen tag. + INFO
 * sits top right and opens the credits (+ description on Longform) right under it, small and right-aligned. SOUND and CLOSE sit where the nav's SOUND and MENU are, so the thumb never moves. Swiping the film
 * sideways = previous / next, tapping it = pause / play. Landscape: the film fills the screen, a CLOSE chip only (bottom right, as always).
 */
export function PlayerMobile({ films, index, onIndex, onClose, longform = false }: Props) {
  const open = index !== null;
  const layer = useRef<HTMLDivElement>(null);
  useDialogFocus(open, layer);
  const film = open ? films[index] : null;
  // The film opens with its sound; MUTE / UNMUTE bottom left controls it (kept from film to film while open).
  // iOS still starts it muted, so it is turned up on play, or on the first touch where the phone refuses.
  const [muted, setMuted] = useState(false);
  useDockCovered(open);

  const frameRef = useRef<HTMLIFrameElement>(null);
  const playerRef = useRef<VimeoPlayer | null>(null);
  // A command sent while the frame is still loading is dropped by the SDK — a tap on PAUSE in the
  // first moments left the film stuck on PLAY. Every command waits for this.
  const readyRef = useRef<Promise<void> | null>(null);
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [landscape, setLandscape] = useState(false);
  const [info, setInfo] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const step = (d: number) => index !== null && onIndex((index + d + films.length) % films.length);

  useEffect(() => {
    if (!open) return;
    sound.duck();
    window.__lenis?.stop();
    const orient = () => setLandscape(isLandscape());
    orient();
    window.addEventListener("resize", orient);
    return () => {
      sound.unduck();
      window.__lenis?.start();
      window.removeEventListener("resize", orient);
    };
  }, [open]);

  useEffect(() => {
    if (!film || !frameRef.current) return;
    const p = new VimeoPlayer(frameRef.current);
    playerRef.current = p;
    readyRef.current = p.ready().catch(() => {});
    setTime(0);
    setDuration(film.duration ?? 0);
    setPlaying(true);
    p.on("timeupdate", (d: { seconds: number; duration: number }) => {
      setTime(d.seconds);
      if (d.duration) setDuration(d.duration);
    });
    p.on("play", () => {
      setPlaying(true);
      // The film starts muted (iOS only lets an embedded film start on its own without sound). With the site's
      // sound on, turn it up now; where the browser refuses (iPhone), the first touch in the player does it.
      if (!mutedRef.current) unmute(p);
    });
    p.on("pause", () => setPlaying(false));
    p.on("ended", () => onIndex((index! + 1) % films.length));
    return () => {
      p.off("timeupdate");
      p.off("play");
      p.off("pause");
      p.off("ended");
      playerRef.current = null;
      readyRef.current = null;
    };
  }, [film, index, films.length, onIndex]);

  useEffect(() => {
    mutedRef.current = muted;
    const p = playerRef.current;
    if (!p) return;
    if (muted) p.setMuted(true).then(() => setSilent(false)).catch(() => {});
    else unmute(p);
  }, [muted]);

  // Ask Vimeo for sound and read back whether it took (a blocked unmute leaves the film muted): `silent` shows the
  // TAP FOR SOUND chip until a touch in the player succeeds.
  const mutedRef = useRef(muted);
  const [silent, setSilent] = useState(false);
  function unmute(p: VimeoPlayer) {
    p.setVolume(1)
      .then(() => p.setMuted(false))
      .then(() => p.getMuted())
      .then((m) => setSilent(m && !mutedRef.current))
      .catch(() => setSilent(!mutedRef.current));
  }

  const toggle = () => {
    const p = playerRef.current;
    if (!p) return;
    // Pause just pauses, Longform too (it does not close the player). The player's own `paused`
    // decides, not our state: autoplay can be refused, and a tap during loading leaves the two apart.
    (readyRef.current ?? Promise.resolve())
      .then(() => p.getPaused())
      .then((paused) => (paused ? p.play() : p.pause()))
      .catch(() => {});
  };

  // Fullscreen: Vimeo's own (native on iPhone), else the film element.
  const fullscreen = () => {
    const p = playerRef.current;
    if (p) p.requestFullscreen().catch(() => frameRef.current?.requestFullscreen?.().catch(() => {}));
    else frameRef.current?.requestFullscreen?.().catch(() => {});
  };

  const seek = (seconds: number) => {
    if (!duration) return;
    const p = playerRef.current;
    (readyRef.current ?? Promise.resolve()).then(() => p?.setCurrentTime(seconds)).catch(() => {});
  };

  const prev = index !== null ? films[(index - 1 + films.length) % films.length] : null;
  const next = index !== null ? films[(index + 1) % films.length] : null;
  const title = (f: Project) => f.short ?? f.title;

  return (
    <AnimatePresence onExitComplete={() => setInfo(false)}>
      {film && (
        <motion.div
          ref={layer}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={`${film.client}, ${title(film)}`}
          className="fixed inset-0 z-[90] overflow-hidden outline-none bg-neutral-1000 text-neutral-300"
          // Any touch in the player is a gesture iOS accepts: use it to give the film its sound.
          onPointerUpCapture={() => {
            if (silent && playerRef.current) unmute(playerRef.current);
          }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={PHONE_MOTION.layer}
          style={BAND}
        >
          {/* Film strip, one band-wide slide per film: posters, the live player on the current one. Portrait
              = a 16:9 band a little above the middle of the screen; landscape = the whole screen,
              covered like object-fit. */}
          <div
            className="absolute overflow-hidden"
            style={landscape ? { top: 0, left: 0, width: "var(--stage-w)", height: "var(--vh)" } : { top: FILM_TOP, left: FILM_LEFT, width: FILM_W, height: FILM_H }}
          >
          <div
            className="flex h-full"
            style={{
              width: `calc(${films.length} * ${landscape ? "var(--stage-w)" : FILM_W})`,
              transform: `translateX(calc(${-index!} * ${landscape ? "var(--stage-w)" : FILM_W}))`,
              transition: `transform 800ms ${EASE_SWEEP}`,
            }}
          >
            {films.map((f, i) => (
              <div key={f.slug} className="relative h-full shrink-0 overflow-hidden bg-neutral-950" style={{ width: landscape ? "var(--stage-w)" : FILM_W }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.poster ?? ""} alt="" className="absolute inset-0 size-full object-cover opacity-60" />
                {i === index && (
                  <iframe
                    key={f.slug}
                    ref={frameRef}
                    src={embedUrl(f.vimeo, true)}
                    title={f.title}
                    // Controls are our own (the frame takes no pointer either): keep keyboard focus out of the Vimeo frame.
                    tabIndex={-1}
                    allow="autoplay; fullscreen; picture-in-picture"
                    className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
                    style={landscape ? { width: "max(var(--stage-w), calc(var(--vh) * 16 / 9))", height: "max(var(--vh), calc(var(--stage-w) * 9 / 16))" } : { width: FILM_W, height: FILM_H }}
                  />
                )}
              </div>
            ))}
          </div>
          </div>

          {/* Tap = pause / play, sideways swipe = next / previous film. */}
          <button
            type="button"
            aria-label={playing ? "Pause" : "Play"}
            onClick={toggle}
            onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
            onTouchEnd={(e) => {
              const t = touch.current;
              touch.current = null;
              if (!t) return;
              const dx = e.changedTouches[0].clientX - t.x;
              if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - t.y)) {
                e.preventDefault();
                step(dx < 0 ? 1 : -1);
              }
            }}
            className="absolute"
            style={landscape ? { top: 0, left: 0, width: "var(--stage-w)", height: "var(--vh)" } : { top: FILM_TOP, left: FILM_LEFT, width: FILM_W, height: FILM_H }}
          />

          {/* Sound is on but the phone kept the film muted: say so, on the film. A touch anywhere fixes it. */}
          {silent && !landscape && (
            <span
              className="chip pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2"
              style={{ top: `calc(${FILM_TOP} + ${FILM_H} / 2)` }}
            >
              Tap for sound
            </span>
          )}

          {/* Top left: the project's caption, client and title in grey chips (the same pair as the Archive list). */}
          <div className={`pointer-events-none absolute top-[20.5px] left-margin flex max-w-[230px] flex-col items-start transition-opacity duration-300 ${landscape ? "opacity-0" : ""}`}>
            <span className="chip-client">{captionOf(film).client}</span>
            {captionOf(film).name && <span className="chip-title">{captionOf(film).name}</span>}
          </div>

          {/* + INFO top right; the credits (and the description on Longform) open right under it,
              right-aligned, in small type: each row a grey tag, the name in 12 bold, the role in 10 caps. */}
          {!landscape && (
            <div className="absolute top-[20.5px] right-margin z-10 flex max-w-[240px] flex-col items-end gap-1">
              <button type="button" aria-expanded={info} onClick={() => setInfo((v) => !v)} className={CHIP}>
                {info ? "− Info" : "+ Info"}
              </button>
              <AnimatePresence>
                {info && (
                  <motion.div
                    key="credits"
                    className="flex flex-col items-end gap-2"
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={PHONE_MOTION.reveal}
                  >
                    {/* The credits as one block: the tags touch, each 1 px over the one above; the
                        description is a second block, 8 under it. */}
                    <div className="flex flex-col items-end">
                      {creditsOf(film).map(([name, role], i) => (
                        <span
                          key={role}
                          className={`flex items-baseline gap-1.5 bg-neutral-200 px-1.5 py-[3px] text-right text-neutral-1000 ${i ? "-mt-px" : ""}`}
                        >
                          <span className="font-sans text-[12px] leading-[1.2] font-bold">{name}</span>
                          <span className="font-sans text-[9px] leading-none font-bold uppercase">{role}</span>
                        </span>
                      ))}
                    </div>
                    {longform && film.description && (
                      <p className="bg-neutral-200 px-1.5 py-[3px] text-right font-sans text-[12px] leading-[1.3] font-medium text-neutral-1000">{film.description}</p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
          {landscape && (
            <button type="button" onClick={onClose} className={`${CHIP} absolute right-margin bottom-4`}>
              {site.player.close}
            </button>
          )}

          {!landscape && (
            <div className="absolute flex flex-col gap-4 px-margin" style={{ top: `calc(${FILM_TOP} + ${FILM_H} + 16px)`, left: FILM_LEFT, width: FILM_W }}>
              {/* One quiet line under the film: previous, pause / play, next as 16 × 16 grey tags with
                  mini icons, the scrub, the time in small grey, fullscreen at the end. Each tag has a 32 px tap area. */}
              <div className="flex items-center gap-3">
                <div className="flex gap-1.5">
                  {films.length > 1 && prev && (
                    <Tag label={`Previous: ${title(prev)}`} onClick={() => step(-1)}>
                      <path d="M2 1h1.5v8H2zM9 1v8L4 5z" />
                    </Tag>
                  )}
                  <Tag label={playing ? "Pause" : "Play"} onClick={toggle}>
                    {playing ? <path d="M2.5 1.5h2v7h-2zM5.5 1.5h2v7h-2z" /> : <path d="M3 1.5v7L8.5 5z" />}
                  </Tag>
                  {films.length > 1 && next && (
                    <Tag label={`Next: ${title(next)}`} onClick={() => step(1)}>
                      <path d="M6.5 1H8v8H6.5zM1 1v8l5-4z" />
                    </Tag>
                  )}
                </div>
                <Scrub time={time} duration={duration} onSeek={seek} />
                <Tag label="Fullscreen" onClick={fullscreen}>
                  <path d="M1 1h3v1.2H2.2V4H1zM9 1v3H7.8V2.2H6V1zM1 9V6h1.2v1.8H4V9zM9 9H6V7.8h1.8V6H9z" />
                </Tag>
              </div>

            </div>
          )}

          {/* MUTE / UNMUTE bottom left and CLOSE bottom right, the same spots as the nav's SFX and MENU
              (sound is always on the left). */}
          {!landscape && (
            <button type="button" onClick={onClose} className={`${CHIP} absolute right-margin bottom-4`}>
              {site.player.close}
            </button>
          )}
          {!landscape && (
            <div
              className="chip absolute bottom-4 left-margin"
            >
              <MuteToggle muted={muted} onToggle={() => setMuted((m) => !m)} />
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
