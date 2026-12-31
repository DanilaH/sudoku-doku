import {expect, it, vi} from 'vitest';
import {initialState,input,newGame,withGame,validateState,travel} from '../src/core/game';
import {openDaily} from '../src/core/daily';
import {puzzles} from '../src/core/bank';
import {MilestoneDelivery,stage,trackAttempt,trackMove} from '../src/core/milestones';
import {encodeProfile,decodeProfile} from '../src/core/profile';

it('records only the first manually entered digit per attempt through note, reload, undo and redo', async () => {
  const game=trackAttempt(newGame(puzzles[0]),'quick');
  const cell=game.givens.indexOf(0);
  const fresh=stage(withGame(initialState(),game),null,game,true);
  const note=trackMove(game,input({...game,selected:cell,noteMode:true},1));
  expect(note.attempt?.moved).toBe(false);
  const moved=trackMove(note,input({...note,selected:cell,noteMode:false},game.solution[cell]));
  const saved=validateState(stage(withGame(fresh,moved),note,moved));
  expect(saved.outbox?.map(e=>e.name)).toEqual(['game_started','attempt_first_move']);
  expect(saved.outbox![1].params).toMatchObject({correct:true,source:'quick',attempt_id:game.attempt?.id});
  const restored=trackAttempt(saved.normal!,'legacy');
  const undone=travel(restored), redo=trackMove(undone,travel(undone,true));
  expect(stage(saved,undone,redo).outbox).toHaveLength(2);
  expect((await decodeProfile(await encodeProfile(saved))).outbox).toBeUndefined();
  const corrupt={...saved,outbox:[{...saved.outbox![0],params:{...saved.outbox![0].params,board:[1]}}]};
  expect(validateState(corrupt).outbox).toEqual([]);
  expect(validateState({...saved,outbox:[{event_id:{toString:false}}]}).outbox).toEqual([]);
});

it('keeps daily attempt IDs independent of the shared date, never invents legacy first moves', () => {
  const game=openDaily(initialState(),'2026-12-20','2026-12-21');
  const first=trackAttempt(game,'today'),second=trackAttempt(game,'calendar');
  expect(first.id).toEqual(second.id);
  expect(first.attempt?.id).not.toEqual(second.attempt?.id);
  expect(trackAttempt(game,'legacy').attempt?.moved).toBe(true);
});

it('delivers only committed IDs, retries without blocking saves and prunes on the next write', async () => {
  vi.useFakeTimers();
  const send=vi.fn().mockRejectedValueOnce(Error('bridge')).mockResolvedValue(undefined);
  const delivery=new MilestoneDelivery(send);
  try {
    const game=trackAttempt(newGame(puzzles[0]),'difficulty');
    const snapshot=stage(withGame(initialState(),game),null,game,true);
    expect(delivery.prepare(snapshot).outbox).toHaveLength(1);
    expect(send).not.toHaveBeenCalled();
    delivery.committed(snapshot);
    await vi.advanceTimersByTimeAsync(100);
    expect(delivery.prepare(snapshot).outbox).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(5100);
    delivery.committed(snapshot);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0].event_id).toEqual(send.mock.calls[1][0].event_id);
    expect(delivery.prepare(snapshot).outbox).toEqual([]);
  } finally {delivery.dispose();vi.useRealTimers()}
});
