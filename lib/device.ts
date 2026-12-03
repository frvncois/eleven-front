"use client";

import { useSyncExternalStore } from "react";

/**
 * Phone or desktop: a phone is a window under 1024 px or a touch-only pointer.
 * The phone gets the phone stage and the pages render their `*Mobile` layouts. Decided before paint in
 * app/layout.tsx (html.phone) and kept in step on resize by components/shell/StageScale, which fires EVENT when the
 * device flips or the stage changes width.
 *
 * The phone stage is drawn at 390 and zoomed to the window, but never more than PHONE_MAX_SCALE: past that (a
 * tablet, a narrow desktop window) the zoom stays put and the stage widens instead, so chips and type keep a
 * phone's size and the layouts get the extra room. Real phones (up to about 500 px) are unchanged.
 */
export const PHONE_W = 390;
export const PHONE_MAX_SCALE = 1.3;
export const DESKTOP_W = 1440;
/** From this stage width the phone layouts count as a tablet: html.tablet, 8 grid columns instead of 5. */
export const TABLET_W = 560;
const EVENT = "eleven-device";

export function detectPhone() {
  const coarse = window.matchMedia("(pointer: coarse)").matches && !window.matchMedia("(pointer: fine)").matches;
  return window.innerWidth < 1024 || coarse;
}

/**
 * The stage for a window: its zoom (screen px per design px) and its width in design px. The before-paint script
 * in app/layout.tsx repeats this arithmetic; keep the two in step.
 */
export function stageFor(innerWidth: number, phone: boolean, scrollbar: number) {
  // The window minus the scrollbar gutter html always reserves (0 on touch screens and with overlay scrollbars).
  const room = innerWidth - scrollbar;
  if (!phone) return { scale: room / DESKTOP_W, width: DESKTOP_W };
  const scale = Math.min(room / PHONE_W, PHONE_MAX_SCALE);
  return { scale, width: room / scale };
}

/** The stage width in design px (--stage-w): 1440 on desktop, 390 or wider on the phone stage. */
export const stageWidth = () =>
  parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--stage-w")) || (isPhone() ? PHONE_W : DESKTOP_W);

/** The stage zoom (--app-scale, set in app/layout.tsx and components/shell/StageScale): screen px per design px. */
export const appScale = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--app-scale")) || 1;

export const isPhone = () => typeof document !== "undefined" && document.documentElement.classList.contains("phone");

/** Tell the page the device or the stage width changed (components/shell/StageScale). */
export const announceStage = () => window.dispatchEvent(new Event(EVENT));

export function setPhone(phone: boolean) {
  const root = document.documentElement;
  if (root.classList.contains("phone") === phone) return false;
  root.classList.toggle("phone", phone);
  return true;
}

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

/**
 * True on the phone stage. The server and the hydration render say desktop; on a phone the stage is
 * hidden until the phone layouts have replaced it (html.phone:not(.phone-ready) in globals.css).
 */
export function usePhone() {
  return useSyncExternalStore(subscribe, isPhone, () => false);
}

/** The stage width in design px, kept in step with the window (390 server side: the phone layouts render on the client). */
export function useStageWidth() {
  return useSyncExternalStore(subscribe, stageWidth, () => PHONE_W);
}
