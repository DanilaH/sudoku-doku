import {App} from '@capacitor/app';
import {Native,isAndroid} from './native';
import {yandex} from './yandex';
export async function event(name:string,params:Record<string,unknown>={}){if(isAndroid())try{await Native.event({name,params:JSON.stringify(params)})}catch{/* Product functionality must not depend on diagnostics. */}}
export async function prepareAd(){if(isAndroid())try{await Native.prepareAd()}catch{}}
let adSequence = 0;
export async function showAd(onImpression: () => void) {
  const requestId = String(++adSequence);
  let recorded = false, closed = false;
  const record = (data?: {requestId?: string}) => {
    if (recorded || closed || (data?.requestId && data.requestId !== requestId)) return;
    recorded = true;
    onImpression();
  };
  if (!isAndroid()) return yandex.showAd(record);

  // A listener may resolve late, be unavailable or never settle. Native also
  // returns the confirmed impression so navigation doesn't depend on it.
  let listener;
  try {
    listener = Native.addListener('adImpression', record).catch(() => null);
    const result = await Native.showAd({ requestId });
    if (result.impression) record();
    return result.shown;
  } catch {
    return false;
  } finally {
    closed = true;
    void listener?.then(handle => handle?.remove()).catch(() => {});
  }
}
let wake: WakeLockSentinel | null = null;
let wakeRevision = 0;
export async function keepAwake(enabled: boolean) {
  if (isAndroid()) return Native.keepAwake({enabled});
  const revision = ++wakeRevision;
  if (!enabled) {
    const previous = wake;
    wake = null;
    await previous?.release();
    return;
  }
  if (!navigator.wakeLock || (wake && !wake.released)) return;
  const lock = await navigator.wakeLock.request('screen');
  // An OS permission dialog can finish after the app was backgrounded.
  if (revision !== wakeRevision) await lock.release();
  else wake = lock;
}
export function nativeLifecycle(active: (v: boolean) => void, back: () => void) {
  if (!isAndroid()) return () => {};
  let disposed = false;
  const listeners = [
    App.addListener('appStateChange', ({ isActive }) => { if (!disposed) active(isActive); }),
    App.addListener('backButton', () => { if (!disposed) back(); }),
  ].map(p => p.catch(() => null));
  return () => {
    disposed = true;
    for (const listener of listeners) void listener.then(l => l?.remove()).catch(() => {});
  };
}
