import type { Command } from './types.js';
import { play } from './play.js';
import { skip } from './skip.js';
import { pause } from './pause.js';
import { resume } from './resume.js';
import { stop } from './stop.js';
import { nowplaying } from './nowplaying.js';

export const commands: Command[] = [play, skip, pause, resume, stop, nowplaying];
