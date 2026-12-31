import { registerPlugin, Capacitor } from '@capacitor/core';

export interface BannerSlot {
  revision: number;
  visible: boolean;
  viewportWidth: number;
  viewportHeight: number;
  top: number;
  left: number;
  width: number;
  height: number;
}
type Haptic = 'input' | 'group' | 'win';
export interface DokuNativePlugin {
  haptic(o: { kind: Haptic }): Promise<void>;
  read(): Promise<{ value: string | null }>;
  write(o: { value: string }): Promise<void>;
  banner(o: BannerSlot): Promise<{ requiredHeight?: number }>;
  prepareAd(): Promise<void>;
  showAd(o: { requestId: string }): Promise<{ shown: boolean; impression?: boolean }>;
  event(o: { name: string; params: string }): Promise<void>;
  keepAwake(o: { enabled: boolean }): Promise<void>;
  addListener(name: 'adImpression' | 'adsReady', fn: (data?: { requestId?: string }) => void):
    Promise<{ remove: () => Promise<void> }>;
}
export const Native = registerPlugin<DokuNativePlugin>('DokuNative');
export const isAndroid = () => Capacitor.getPlatform() === 'android';

export function playHaptic(kind: Haptic): void {
  try {
    if (!isAndroid() || document.hidden) return;
    void Native.haptic({ kind }).catch(() => {});
  } catch {
    // An unavailable bridge must never interrupt input or saving.
  }
}
