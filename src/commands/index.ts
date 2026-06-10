import type { Command } from './types.js';
import { play } from './play.js';
import { skip } from './skip.js';
import { pause } from './pause.js';
import { resume } from './resume.js';
import { stop } from './stop.js';
import { nowplaying } from './nowplaying.js';
import { queue } from './queue.js';
import { shuffle } from './shuffle.js';
import { loop } from './loop.js';
import { remove } from './remove.js';
import { move } from './move.js';
import { jump } from './jump.js';
import { clear } from './clear.js';

export const commands: Command[] = [
  play,
  skip,
  pause,
  resume,
  stop,
  nowplaying,
  queue,
  shuffle,
  loop,
  remove,
  move,
  jump,
  clear,
];
