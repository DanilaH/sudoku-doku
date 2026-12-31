import { expect, it, vi } from 'vitest';
import { Foreground } from '../src/platform/foreground';

it('waits for every source and consumes a transition before invoking it', () => {
  const fg = new Foreground();
  const next = vi.fn(() => fg.set('android', false));
  fg.set('focus', true);
  fg.set('android', true);
  fg.set('platform', true);
  fg.whenActive(next);
  fg.set('focus', false);
  fg.set('android', false);
  expect(next).not.toHaveBeenCalled();
  fg.set('platform', false);
  fg.set('platform', false);
  expect(next).toHaveBeenCalledTimes(1);
});

it('does not revive a cancelled transition or confuse focus and page visibility', () => {
  const fg = new Foreground();
  const next = vi.fn();
  fg.set('page', true);
  fg.set('focus', false);
  fg.whenActive(next);
  fg.cancel();
  fg.set('page', false);
  expect(next).not.toHaveBeenCalled();
  fg.whenActive(next);
  expect(next).toHaveBeenCalledTimes(1);
});
