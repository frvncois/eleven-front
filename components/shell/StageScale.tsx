"use client";

import { useEffect } from "react";
import { TABLET_W, announceStage, detectPhone, setPhone, stageFor } from "@/lib/device";

/** Scrollbar width (0 with overlay scrollbars), measured on a probe; the page reserves it on every route. */
function scrollbarWidth() {
  const d = document.createElement("div");
  d.style.cssText = "position:absolute;top:-999px;width:99px;height:99px;overflow:scroll";
  document.documentElement.appendChild(d);
  const w = d.offsetWidth - d.clientWidth;
  d.remove();
  return w;
}

/**
 * Keeps --app-scale and --vh in step with the window (see app/layout.tsx). The scale uses the window
 * minus the scrollbar gutter (html has scrollbar-gutter: stable), so the fixed nav and the content
 * share one 1440 grid on browsers with classic scrollbars too, whether or not the page scrolls.
 * On a phone (lib/device) the stage is the phone stage instead (390, or wider past the zoom cap: --stage-w);
 * html.phone flips with the window, html.tablet marks a phone stage wide enough for the 8-column grid.
 */
export function StageScale() {
  useEffect(() => {
    const root = document.documentElement;
    const bar = scrollbarWidth();
    let width = 0;
    const update = () => {
      const phone = detectPhone();
      const flipped = setPhone(phone);
      const stage = stageFor(window.innerWidth, phone, bar);
      const s = Number(stage.scale.toFixed(4));
      const w = phone ? Number(((window.innerWidth - bar) / s).toFixed(2)) : stage.width;
      root.style.setProperty("--app-scale", String(s));
      root.style.setProperty("--stage-w", `${w}px`);
      root.style.setProperty("--vh", `${(window.innerHeight / s).toFixed(2)}px`);
      root.classList.toggle("tablet", phone && w >= TABLET_W);
      if (flipped || w !== width) announceStage();
      width = w;
    };
    update();
    // The phone layouts have replaced the hydrated desktop ones by the second frame: show the stage.
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("phone-ready")));
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return null;
}
