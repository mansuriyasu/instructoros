"use client";

import { useEffect } from "react";

const OPEN_LAYER_SELECTOR = [
  '[role="dialog"][data-state="open"]',
  '[role="alertdialog"][data-state="open"]',
  '[role="menu"][data-state="open"]',
  '[data-radix-popper-content-wrapper] [data-state="open"]',
].join(",");

/**
 * Leaving the app mid-animation (e.g. tapping a Waze or WhatsApp link that
 * switches apps while a dialog is closing) can stop the browser from firing
 * `animationend`. Radix then keeps the closed overlay mounted and leaves
 * `pointer-events: none` on <body>, so every tap is ignored on return.
 * When the page becomes visible again this finishes those stuck closing
 * animations and, if nothing is open, gives taps back to the page.
 */
export function PageResumeRecovery() {
  useEffect(() => {
    let timer: number | undefined;

    const recover = () => {
      // Elements still in their closing state: let Radix finish unmounting them.
      document.querySelectorAll<HTMLElement>('[data-state="closed"]').forEach((element) => {
        const animationName = getComputedStyle(element).animationName;
        if (!animationName || animationName === "none") return;
        animationName.split(",").forEach((name) => {
          element.dispatchEvent(new AnimationEvent("animationend", { animationName: name.trim(), bubbles: true }));
        });
      });

      if (!document.querySelector(OPEN_LAYER_SELECTOR) && document.body.style.pointerEvents === "none") {
        document.body.style.pointerEvents = "";
      }
    };

    const scheduleRecover = () => {
      if (document.visibilityState !== "visible") return;
      window.clearTimeout(timer);
      // Give normal animations a moment to finish on their own first.
      timer = window.setTimeout(recover, 600);
    };

    document.addEventListener("visibilitychange", scheduleRecover);
    window.addEventListener("pageshow", scheduleRecover);
    window.addEventListener("focus", scheduleRecover);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", scheduleRecover);
      window.removeEventListener("pageshow", scheduleRecover);
      window.removeEventListener("focus", scheduleRecover);
    };
  }, []);

  return null;
}
