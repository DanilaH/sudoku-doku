import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {packPuzzle,unpackPuzzle} from '../src/core/bankCodec';
import {puzzles} from '../src/core/bank';
import {allDailyPuzzles} from '../src/core/daily';

it('ships every original ID, grid, solution and level in its original position',()=>{
 const raw=['puzzles-v1','puzzles-v2-extra','daily-v2'].flatMap(file=>
   readFileSync('bank/'+file+'.jsonl','utf8').trim().split('\n').map(row=>JSON.parse(row)));
 const expected=raw.map(({puzzle_id,difficulty,givens,solution})=>({difficulty,givens,solution,puzzle_id}));
 expect([...puzzles,...allDailyPuzzles()]).toEqual(expected);
 expect(raw.map(p=>unpackPuzzle(packPuzzle(p)))).toEqual(expected);
 expect(()=>packPuzzle({...raw[0],solution:'0'})).toThrow();
});
