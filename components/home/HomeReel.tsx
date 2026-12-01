"use client";

import { useEffect, useRef } from "react";
import { sound } from "@/lib/sound";

/**
 * Media/Reel: the full-screen reel. On the sound bus, so the gate, mute and overlays control it.
 * `crossOrigin="anonymous"` is set in the markup, before the source loads: the bus routes the element through Web
 * Audio (sound.registerMedia), and a media element fetched without CORS plays silent once routed. The Strapi media
 * host answers every origin with Access-Control-Allow-Origin: *, so the CORS fetch succeeds.
 * It plays under the gate (a band of it shows below the panel) and keeps playing as the gate swings away: no
 * restart, so opening the gate reads as one continuous shot. `paused`: the visitor's pause (Home's click on the reel,
 * the Longform player's gesture); it otherwise loops forever.
 */
export function HomeReel({ src, poster, paused = false }: { src: string; poster: string; paused?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // React does not serialize `muted`; force it so autoplay is allowed before the gate unlocks audio.
    el.muted = true;
    const off = sound.registerMedia(el);
    el.play().catch(() => {});
    return off;
  }, []);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (paused) el.pause();
    else el.play().catch(() => {});
  }, [paused]);
  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      crossOrigin="anonymous"
      autoPlay
      loop
      playsInline
      preload="auto"
      className="absolute inset-0 size-full object-cover"
    />
  );
}
