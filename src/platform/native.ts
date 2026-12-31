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
export interface DokuNativePlugin {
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
