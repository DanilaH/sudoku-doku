import { afterEach, expect, it, vi } from "vitest";
import { initialState } from "../src/core/game";
import { ProfileStorage } from "../src/platform/accounts";
import { SaveQueue } from "../src/platform/storage";
import { YandexStorage } from "../src/platform/yandexStorage";

afterEach(() => vi.unstubAllGlobals());

const state = (revision = 1, name = 'Профиль') => ({
  ...initialState(), revision, profile: { name, updatedAt: 10 },
});

function memory(initial: string | null = null) {
  let raw = initial;
  return { read: async () => raw, write: async (value: string) => { raw = value; } };
}

it('captures local bytes before yielding and rejects conflicting or stale revisions', async () => {
  const storage = memory();
  const q = new SaveQueue(storage);
  const original = state();
  const write = q.saveLocal(original);
  original.profile.name = 'Изменено';
  await write;
  expect(await storage.read()).toBe(JSON.stringify(state()));
  await expect(q.saveLocal(original)).rejects.toThrow('Conflicting revision');
  await expect(q.saveLocal(state(0))).rejects.toThrow('Stale revision');
  await q.flush();
  const restored = new SaveQueue(storage);
  await restored.load();
  await expect(restored.saveLocal(original)).rejects.toThrow('Conflicting revision');
  await restored.saveLocal(state());
});

it('only permits the identical or a newer snapshot after a failed write', async () => {
  const storage = memory();
  const write = vi.spyOn(storage, 'write').mockRejectedValueOnce(Error('disk'));
  const q = new SaveQueue(storage);
  const first = q.saveLocal(state(8));
  expect(q.saveLocal(state(8))).toBe(first);
  await expect(first).rejects.toThrow('disk');
  await expect(q.saveLocal(state(7))).rejects.toThrow('Stale');
  await expect(q.saveLocal(state(8, 'Другое'))).rejects.toThrow('Conflicting');
  await expect(q.flush()).rejects.toThrow('disk');
  await q.saveLocal(state(8));
  await q.saveLocal(state(8));
  expect(write).toHaveBeenCalledTimes(2);
});

it('keeps unknown inactive data intact and blocks activation of that profile only', async () => {
  const future = { version: 999, opaque: { history: ['untouched'] } };
  const base = memory(JSON.stringify({
    format: 'profiles-v1', active: 'guest', profiles: { guest: state(), 'yandex:other': future },
  }));
  const store = new ProfileStorage(base);
  const queue = new SaveQueue(store);
  expect(await queue.load()).toEqual(state());
  await queue.saveLocal(state(2));
  await expect(store.connect('yandex:other', null)).rejects.toThrow();
  expect(store.accountId).toBeNull();
  const vault = JSON.parse((await base.read())!);
  expect(vault.profiles['yandex:other']).toEqual(future);
  expect(vault.profiles.guest).toEqual(state(2));
  vault.active = 'yandex:other';
  await base.write(JSON.stringify(vault));
  await expect(new ProfileStorage(base).read()).rejects.toThrow();
  expect(await base.read()).toEqual(JSON.stringify(vault));
});

it('never applies a pending guest write to a newly selected account, including after a round trip', async () => {
  const base = memory(JSON.stringify(state()));
  const store = new ProfileStorage(base);
  const guest = new SaveQueue(store);
  await guest.load();
  const pending = guest.saveLocal(state(9));
  const connect = store.connect('yandex:one', null);
  await expect(pending).rejects.toThrow();
  await connect;
  const before = await base.read();
  await expect(guest.saveLocal(state(10))).rejects.toThrow('Profile changed');
  expect(await base.read()).toBe(before);
  await store.disconnect();
  await expect(guest.saveLocal(state(11))).rejects.toThrow('Profile changed');
  expect(JSON.parse((await store.read())!).results).toHaveLength(0);
});

function web(initial: string | null, quota = Infinity) {
  let raw = initial;
  return {
    getItem: (_key: string) => raw,
    setItem: (_key: string, next: string) => {
      if (next.length > quota) throw new DOMException('Too big', 'QuotaExceededError');
      raw = next;
    },
  };
}

it('does not migrate future data or silently replace unreadable saves', async () => {
  const legacy = web('{"version":999}');
  vi.stubGlobal('window', { localStorage: legacy });
  const sdk = web(null);
  await expect(new ProfileStorage(new YandexStorage(sdk)).read()).rejects.toThrow();
  expect(sdk.getItem('sudoku-doku-v1')).toBeNull();
  expect(legacy.getItem('sudoku-doku-v1')).toBe('{"version":999}');
});

it('uses a lossless local envelope only on quota pressure and preserves the previous copy on failure', async () => {
  const large = JSON.stringify({ ...state(), extra: 'данные'.repeat(50000) });
  const sdk = web(null, 5000);
  vi.stubGlobal('window', { localStorage: sdk });
  const store = new YandexStorage(sdk);
  await store.read();
  await store.write(large);
  expect(sdk.getItem('sudoku-doku-v1')!.length).toBeLessThan(5000);
  expect(await new YandexStorage(sdk).read()).toBe(large);
  vi.stubGlobal('CompressionStream', undefined);
  await expect(store.write(large + ' ')).rejects.toThrow();
  expect(await new YandexStorage(sdk).read()).toBe(large);
});

it('preserves changes from a local-only boot when the SDK returns', async () => {
  const legacy = web(JSON.stringify(state(1)));
  const sdk = web(null);
  vi.stubGlobal('window', { localStorage: legacy });
  const first = new ProfileStorage(new YandexStorage(sdk));
  await first.read();
  expect(sdk.getItem('sudoku-doku-v1')).toBe(JSON.stringify(state(1)));
  const offline = new SaveQueue(new ProfileStorage(new YandexStorage()));
  await offline.load();
  await offline.saveLocal(state(2, 'Новый'));
  const online = new SaveQueue(new ProfileStorage(new YandexStorage(sdk)));
  expect(await online.load()).toEqual(state(2, 'Новый'));
  expect(sdk.getItem('sudoku-doku-v1')).toBe(JSON.stringify(state(2, 'Новый')));
});

it('does not compare revision numbers across Yandex accounts or overwrite an unrelated legacy copy', async () => {
  const vault = (active: string, revision: number) => JSON.stringify({
    format: 'profiles-v1', active, profiles: { [active]: state(revision) },
  });
  const legacy = web(vault('yandex:a', 50));
  vi.stubGlobal('window', { localStorage: legacy });
  const sdk = web(vault('yandex:b', 1));
  const store = new ProfileStorage(new YandexStorage(sdk));
  const online = new SaveQueue(store);
  expect(await online.load()).toEqual(state(1));
  expect(store.accountId).toBe('yandex:b');
  await online.saveLocal(state(2));
  expect(legacy.getItem('sudoku-doku-v1')).toBe(vault('yandex:a', 50));
  expect(sdk.getItem('sudoku-doku-v1')).toBe(vault('yandex:b', 2));
});
