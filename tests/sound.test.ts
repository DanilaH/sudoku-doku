import {expect,it,vi} from 'vitest';
import {playSound, stopSound} from '../src/platform/sound';

it('coalesces wake requests and discards stale button feedback after a slow audio resume',async()=>{
  vi.useFakeTimers();
  const source=vi.fn(), decode=vi.fn(() => Promise.resolve({}));
  let wake!:()=>void;
  const resume=vi.fn(()=>new Promise<void>(r=>{wake=r}));
  vi.stubGlobal('document',{hidden:false});
  vi.stubGlobal('AudioContext',class {
    state='suspended';resume=resume;createBufferSource=source;decodeAudioData=decode;
  });
  try {
    playSound('input');
    await vi.advanceTimersByTimeAsync(50);
    playSound('select');
    expect(resume).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(500);
    wake();
    await vi.advanceTimersByTimeAsync(1);
    expect(source).not.toHaveBeenCalled();
  } finally {stopSound();vi.unstubAllGlobals();vi.useRealTimers()}
});
