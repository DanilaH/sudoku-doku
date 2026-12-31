import { afterEach, expect, it, vi } from 'vitest';
import { fullscreenController } from '../src/platform/yandex';

afterEach(() => { vi.useRealTimers(); });

function fakeSDK() {
  type Ads = NonNullable<Parameters<ReturnType<typeof fullscreenController>>[0]>;
  const calls: Parameters<Ads['showFullscreenAdv']>[0]['callbacks'][] = [];
  const ads: Ads = {
    showFullscreenAdv: ({ callbacks }) => { calls.push(callbacks); },
    showBannerAdv: vi.fn(), hideBannerAdv: vi.fn(),
  };
  return { calls, ads };
}

it('times out before opening and ignores late callbacks from the old ad', async () => {
  vi.useFakeTimers();
  const show = fullscreenController(), impression = vi.fn();
  const { calls, ads } = fakeSDK();
  const lost = show(ads, impression);
  vi.advanceTimersByTime(10001);
  await expect(lost).resolves.toBe(false);
  const retry = show(ads, impression);
  calls[0].onOpen();
  calls[0].onClose(true);
  expect(impression).not.toHaveBeenCalled();
  await expect(show(ads, impression)).resolves.toBe(false);
  calls[1].onOpen();
  vi.advanceTimersByTime(180000);
  await expect(show(ads, impression)).resolves.toBe(false);
  expect(calls).toHaveLength(2);
  calls[1].onClose(true);
  calls[1].onClose(true);
  calls[1].onError(Error('late'));
  await expect(retry).resolves.toBe(true);
  expect(impression).toHaveBeenCalledTimes(1);
});

it('releases the lock after offline, rejected and throwing SDK requests', async () => {
  const show = fullscreenController(), impression = vi.fn();
  const { calls, ads } = fakeSDK();
  const result = show(ads, impression);
  calls[0].onOffline();
  await expect(result).resolves.toBe(false);
  ads.showFullscreenAdv = async () => { throw Error('offline'); };
  await expect(show(ads, impression)).resolves.toBe(false);
  ads.showFullscreenAdv = () => { throw Error('offline'); };
  await expect(show(ads, impression)).resolves.toBe(false);
  expect(impression).not.toHaveBeenCalled();
});
