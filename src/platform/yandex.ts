import type { AccountAdapter } from './accounts';
import { YandexStorage } from './yandexStorage';

interface Player {
  isAuthorized(): boolean;
  getUniqueID(): string;
  getName(): string;
  getData(keys: string[]): Promise<{ dokuProfile?: string }>;
  setData(data: { dokuProfile: string }, flush: boolean): Promise<void>;
}
interface FullscreenCallbacks {
  onOpen(): void;
  onClose(shown: boolean): void;
  onError(error: unknown): void;
  onOffline(): void;
}
interface YSDK {
  getPlayer(): Promise<Player>;
  getStorage?(): Promise<Storage>;
  auth: { openAuthDialog(): Promise<void> };
  features?: { LoadingAPI?: { ready(): void }; GameplayAPI?: { start(): void; stop(): void } };
  adv: {
    showFullscreenAdv(o: { callbacks: FullscreenCallbacks }): void | Promise<void>;
    showBannerAdv(): Promise<unknown>;
    hideBannerAdv(): Promise<unknown>;
  };
  on(n: string, f: () => void): void;
  off(n: string, f: () => void): void;
}
declare global { interface Window { YaGames?: { init(): Promise<YSDK> } } }

let sdk: YSDK | undefined;
let boot: Promise<boolean> | undefined;
let storage: Storage | undefined;
let ready = false;
let playing = false;
let bannerVisible = false;
let bannerRevision = 0;
let paused = false;
const subscribers = new Set<(value: boolean) => void>();

function setPaused(value: boolean) {
  paused = value;
  subscribers.forEach(notify => notify(value));
}
const pause = () => setPaused(true);
const resume = () => setPaused(false);

function attempt(call: () => unknown) {
  try {
    void Promise.resolve(call()).catch(() => {});
  } catch { /* An optional platform hook must not interrupt local gameplay. */ }
}
function subscribe() {
  attempt(() => sdk?.on('game_api_pause', pause));
  attempt(() => sdk?.on('game_api_resume', resume));
}

function loadSDK(): Promise<YSDK | undefined> {
  return new Promise(resolve => {
    let settled = false;
    const script = document.createElement('script');
    const finish = (candidate?: YSDK) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      script.onerror = null;
      script.onload = null;
      resolve(candidate);
    };
    const timer = setTimeout(finish, 5000);
    const init = async () => {
      try { finish(await window.YaGames?.init()); } catch { finish(); }
    };
    if (window.YaGames?.init) { void init(); return; }
    script.src = '/sdk.js';
    script.onerror = () => finish();
    script.onload = init;
    try { document.head.append(script); } catch { finish(); }
  });
}

async function initialize() {
  sdk = await loadSDK();
  if (!sdk) return false;
  // Capture pause events before the SDK storage promise or any profile loads.
  if (subscribers.size) subscribe();
  if (sdk.getStorage) {
    let timer: number | undefined;
    try {
      storage = await Promise.race([
        sdk.getStorage(),
        new Promise<undefined>(resolve => { timer = window.setTimeout(resolve, 3000); }),
      ]);
    } catch { /* Use the legacy browser store. */ }
    finally { clearTimeout(timer); }
  }
  return true;
}

export function initYandex() {
  if (import.meta.env.MODE !== 'yandex') return Promise.resolve(false);
  return boot ??= initialize();
}

/** Each SDK request owns its own completion and timer. A late callback cannot
 * unlock another presentation, count an impression or continue twice. */
export function fullscreenController() {
  let busy = false;
  return (ads: YSDK['adv'] | undefined, onImpression: () => void): Promise<boolean> => {
    if (!ads || busy) return Promise.resolve(false);
    busy = true;
    return new Promise(resolve => {
      let finished = false;
      const done = (shown: boolean) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        if (shown) attempt(onImpression);
        busy = false;
        resolve(shown);
      };
      const fail = () => done(false);
      // Bound a lost pre-show callback. Once opened, an arbitrary timer
      // cannot establish that the player is back from a visible ad.
      const timer = setTimeout(fail, 10000);
      try {
        const result = ads.showFullscreenAdv({ callbacks: {
          onOpen: () => { if (!finished) clearTimeout(timer); },
          onClose: shown => done(shown === true),
          onError: fail,
          onOffline: fail,
        } });
        void Promise.resolve(result).catch(fail);
      } catch { fail(); }
    });
  };
}
const show = fullscreenController();

export const yandex = {
  storage: () => new YandexStorage(storage),
  ready() {
    if (ready || !sdk) return;
    ready = true;
    attempt(() => sdk?.features?.LoadingAPI?.ready());
  },
  gameplay(running: boolean) {
    if (!sdk || running === playing) return;
    playing = running;
    attempt(() => {
      const api = sdk?.features?.GameplayAPI;
      return running ? api?.start() : api?.stop();
    });
  },
  listen(onPause: () => void, onResume: () => void) {
    const notify = (active: boolean) => active ? onPause() : onResume();
    subscribers.add(notify);
    if (paused) onPause();
    if (sdk && subscribers.size === 1) subscribe();
    return () => {
      if (!subscribers.delete(notify) || subscribers.size) return;
      attempt(() => sdk?.off('game_api_pause', pause));
      attempt(() => sdk?.off('game_api_resume', resume));
    };
  },
  async banner(visible: boolean) {
    // Android needs every geometry update. The SDK owns the Yandex slot
    // and needs only visibility changes, including after a resize.
    if (!sdk || bannerVisible === visible) return;
    const revision = ++bannerRevision;
    bannerVisible = visible;
    try {
      if (visible) await sdk.adv.showBannerAdv();
      else await sdk.adv.hideBannerAdv();
    } catch {
      if (revision === bannerRevision) bannerVisible = !visible;
    }
  },
  showAd: (onImpression: () => void) => show(sdk?.adv, onImpression),
};

function timeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(Error(
      'Нет ответа от облака. Прогресс сохранён на устройстве.',
    )), 12000);
    promise.then(value => { clearTimeout(timer); resolve(value); },
      error => { clearTimeout(timer); reject(error); });
  });
}

async function playerFor(id: string) {
  if (!sdk) throw Error('Нет подключения к платформе. Прогресс сохранён на устройстве.');
  const player = await timeout(sdk.getPlayer());
  if (!player.isAuthorized() || !player.getUniqueID() || `yandex:${player.getUniqueID()}` !== id) {
    throw Error('Аккаунт изменился. Подключите нужный профиль. Данные не смешаны.');
  }
  return player;
}

// A timeout bounds the UI wait, but cannot cancel a write already sent to the
// SDK. Do not start another upload for this account until that call settles.
const uploads = new Set<string>();

export const yandexAccount: AccountAdapter = {
  get available() { return Boolean(sdk?.getPlayer); },
  async account(interactive) {
    if (!sdk) throw Error('Платформа недоступна. Попробуйте позже.');
    let p = await timeout(sdk.getPlayer());
    if (!p.isAuthorized() && interactive) {
      await timeout(sdk.auth.openAuthDialog());
      p = await timeout(sdk.getPlayer());
    }
    if (!p.isAuthorized() || !p.getUniqueID()) return null;
    return { id: `yandex:${p.getUniqueID()}`, name: p.getName() };
  },
  async read(id) {
    const player = await playerFor(id);
    const data = await timeout(player.getData(['dokuProfile']));
    // Authentication can change while a read is in flight. Do not commit the
    // old account's reply into the currently displayed profile.
    await playerFor(id);
    return data.dokuProfile ?? null;
  },
  async write(id, value) {
    if (new TextEncoder().encode(JSON.stringify({ dokuProfile: value })).length > 195000) {
      throw Error('Облачное сохранение превышает лимит платформы. Полный прогресс сохранён на устройстве.');
    }
    const player = await playerFor(id);
    if (uploads.has(id)) throw Error('Облако ещё сохраняет данные. Прогресс остался на устройстве.');
    uploads.add(id);
    const write = async () => {
      try { await player.setData({ dokuProfile: value }, true); }
      finally { uploads.delete(id); }
    };
    await timeout(write());
  },
};
