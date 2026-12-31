import {useEffect, useState, type RefObject} from "react";
import {ActiveClock, formatTime} from "../core/time";

// Keep periodic updates inside the clock. Unmounting or hiding this label
// never changes the monotonic timer used for saves and statistics.
export function GameTimer({clock, running, value}: {
  clock: RefObject<ActiveClock>; running: boolean; value: number;
}) {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!running) return;
    let timer: number;
    const tick = () => {
      const elapsed = clock.current.value(performance.now());
      redraw(Math.floor(elapsed / 1000));
      timer = window.setTimeout(tick, 1001 - elapsed % 1000);
    };
    tick();
    return () => clearTimeout(timer);
  }, [running, clock]);
  return <span aria-label="Активное время">{formatTime(running ? clock.current.value(performance.now()) : value)}</span>;
}
