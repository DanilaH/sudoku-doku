import { expect, it, vi } from "vitest";
import { Native } from "../src/platform/native";
import { showAd } from "../src/platform";

vi.mock("../src/platform/native", () => ({
  isAndroid: () => true,
  Native: { addListener: vi.fn(), showAd: vi.fn() },
}));

it("returns the native impression even if listener registration is pending", async () => {
  const remove = vi.fn(async () => {});
  let register!: (l: {remove: typeof remove}) => void;
  vi.mocked(Native.addListener).mockReturnValue(new Promise(resolve => { register = resolve; }));
  vi.mocked(Native.showAd).mockResolvedValue({ shown: true, impression: true });
  const save = vi.fn();
  expect(await showAd(save)).toBe(true);
  expect(save).toHaveBeenCalledTimes(1);
  register({ remove });
  await vi.waitFor(() => expect(remove).toHaveBeenCalledTimes(1));
});

it("ignores stale impression data and repeated events after close", async () => {
  let notify!: (data: {requestId: string}) => void;
  vi.mocked(Native.addListener).mockImplementation(async (_name, fn) => {
    notify = fn;
    return { remove: async () => {} };
  });
  const save = vi.fn();
  let shownId = "";
  vi.mocked(Native.showAd).mockImplementation(async ({ requestId }) => {
    shownId = requestId;
    notify({ requestId: "previous" });
    return { shown: false, impression: false };
  });
  const shown = await showAd(save);
  expect(shownId).not.toBe("");
  notify({ requestId: shownId });
  expect(shown).toBe(false);
  expect(save).not.toHaveBeenCalled();
});

it("does not depend on a working listener to close a real ad", async () => {
  vi.mocked(Native.addListener).mockRejectedValue(new Error("listener missing"));
  vi.mocked(Native.showAd).mockResolvedValue({ shown: true, impression: false });
  const save = vi.fn();
  expect(await showAd(save)).toBe(true);
  expect(save).not.toHaveBeenCalled();
});
