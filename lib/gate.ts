"use client";

/**
 * The sound gate, once per page load: every full load of the home (a first visit, a reload, a link from outside)
 * shows the gate and its count; moving to another page and back through the nav does not. Kept in memory, not in
 * sessionStorage, so a reload is a fresh start and the server-rendered gate is never flashed and then removed.
 * The floss logo goes straight to the home; on the home itself, clicking the floss reopens the gate (desktop and
 * phone).
 */
const EVENT = "eleven-gate";
let seen = false;

export function gateSeen() {
  return seen;
}

export function setGateSeen(next: boolean) {
  seen = next;
  window.dispatchEvent(new Event(EVENT));
}

export function subscribeGate(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
