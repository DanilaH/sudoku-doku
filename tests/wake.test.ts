import {expect, it, vi} from "vitest";
import {keepAwake} from "../src/platform";

it("releases an older wake lock even when the OS grants it after returning", async () => {
  const early = {release:vi.fn()}, current = {release:vi.fn()};
  let grant!: (lock: typeof early) => void;
  const request = vi.fn().mockReturnValueOnce(new Promise(resolve => {grant=resolve}))
    .mockResolvedValueOnce(current);
  vi.stubGlobal("navigator", {wakeLock:{request}});
  try {
    const late=keepAwake(true);
    await keepAwake(false);
    await keepAwake(true);
    grant(early);
    await late;
    expect(early.release).toHaveBeenCalledOnce();
    expect(current.release).not.toHaveBeenCalled();
    await keepAwake(true);
    expect(request).toHaveBeenCalledTimes(2);
    await keepAwake(false);
    expect(current.release).toHaveBeenCalledOnce();
  } finally { vi.unstubAllGlobals(); }
});
