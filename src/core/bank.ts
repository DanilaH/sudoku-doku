import extra from '../../bank/puzzles-v2-extra.jsonl?raw';
import raw from '../../bank/puzzles-v1.jsonl?raw';
import {unpackPuzzle} from './bankCodec';
import type {PuzzleRef} from './game';

export type Puzzle = PuzzleRef;
export const legacyPuzzles = raw.trim().split('\n').map(unpackPuzzle);
export const puzzles = legacyPuzzles.concat(extra.trim().split('\n').map(unpackPuzzle));
export const BANK_VERSION = 2;
