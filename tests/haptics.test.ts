import { afterEach, expect, it, vi } from "vitest";
import { initialState, validateState } from "../src/core/game";
import { decodeProfile, encodeProfile, mergeProfiles } from "../src/core/profile";
import { playHaptic } from "../src/platform/native";

const { haptic, platform } = vi.hoisted(() => ({
  haptic: vi.fn(),
  platform: vi.fn(),
}));
vi.mock("@capacitor/core", () => ({
  Capacitor: { getPlatform: platform },
  registerPlugin: () => ({ haptic }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it("migrates pre-0.17 saves and preserves the independent local haptics preference", async () => {
  const initial = initialState();
  expect(initial.settings.haptics).toBe(true);
  const old = { ...initial, settings: { ...initial.settings, sound: false, haptics: undefined } };
  const migrated = validateState(JSON.parse(JSON.stringify(old)));
  expect(migrated.settings).toMatchObject({ haptics: true, sound: false });
  expect(() => validateState({ ...initial, settings: { ...initial.settings, haptics: "yes" } })).toThrow();
  initial.settings.haptics = false;
  expect(validateState(initial).settings).toMatchObject({ haptics: false, sound: true });
  const cloud = await decodeProfile(await encodeProfile(initial));
  expect(cloud.settings.haptics).toBe(false);
  expect(mergeProfiles(initial, migrated).settings.haptics).toBe(false);
});

it("sends only visible Android feedback and tolerates missing or rejected native calls", () => {
  vi.stubGlobal("document", { hidden: false });
  platform.mockReturnValue("web");
  playHaptic("input");
  platform.mockReturnValue("android");
  vi.stubGlobal("document", { hidden: true });
  playHaptic("win");
  expect(haptic).not.toHaveBeenCalled();
  vi.stubGlobal("document", { hidden: false });
  haptic.mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error("activity stopped"))
    .mockImplementationOnce(() => { throw new Error("bridge unavailable"); });
  for (const kind of ["input", "group", "win"] as const) {
    expect(() => playHaptic(kind)).not.toThrow();
  }
  expect(haptic.mock.calls).toEqual([[{ kind: "input" }], [{ kind: "group" }], [{ kind: "win" }]]);
});
