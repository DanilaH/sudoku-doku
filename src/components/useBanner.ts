import { useLayoutEffect, type RefObject } from "react";
import { platform } from "../platform/adapter";
import { isAndroid } from "../platform/native";

// Monotone across virtual screen changes and a WebView navigation. Leave
// ample room for independent hidden/visible updates in the same millisecond.
let revision = Math.trunc(performance.timeOrigin || Date.now()) * 1000;
const hidden = { visible: false, viewportWidth: 0, viewportHeight: 0, top: 0, left: 0, width: 0, height: 0 };

export function useBanner(slot: RefObject<HTMLDivElement | null>, allowed: boolean) {
  useLayoutEffect(() => {
    if (!platform.adsAvailable) return;
    const element = slot.current;
    const hide = () => {
      void platform.ads.banner({ ...hidden, revision: ++revision }).catch(() => {});
    };
    if (!allowed || !element) {
      hide();
      return;
    }

    let frame = 0, disposed = false;
    function schedule() {
      if (!disposed && !frame) frame = requestAnimationFrame(update);
    }
    function update() {
      frame = 0;
      if (disposed || !element?.isConnected) return;
      const rect = element.getBoundingClientRect();
      const viewportWidth = document.documentElement.getBoundingClientRect().width;
      const viewportHeight = window.innerHeight;
      if (document.hidden || !rect.width || !rect.height || rect.top < 0 ||
          rect.left < 0 || rect.right > viewportWidth || rect.bottom > viewportHeight) {
        hide();
        return;
      }
      const request = ++revision;
      void platform.ads.banner({
        visible: true, revision: request, viewportWidth, viewportHeight,
        top: rect.top, left: rect.left, width: rect.width, height: rect.height,
      }).then(result => {
        if (!isAndroid() || disposed || request !== revision) return;
        const height = (result as {requiredHeight?: number} | undefined)?.requiredHeight;
        // Reserve only a small, bounded correction. Larger creatives remain
        // hidden instead of displacing the keypad. Never shrink on no-fill.
        if (typeof height === "number" && Number.isFinite(height) && height > rect.height && height <= 110) {
          document.documentElement.style.setProperty("--ad-height", Math.ceil(height) + "px");
          schedule();
        }
      }).catch(() => {});
    }

    const ready = platform.ads.listenReady(schedule).catch(() => null);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    observer?.observe(element);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule);
    // A CSS transition can change the slot's position without resizing it.
    const screen = element.closest(".screen-content");
    const settled = (e: Event) => { if (e.target === screen) schedule(); };
    screen?.addEventListener("animationend", settled);
    schedule();
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      void ready.then(h => h?.remove()).catch(() => {});
      observer?.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule);
      screen?.removeEventListener("animationend", settled);
      hide();
    };
  }, [slot, allowed]);
}
