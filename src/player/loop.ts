import { QueueRepeatMode } from 'discord-player';
import type { LoopMode } from './embeds.js';

export const LOOP_MODE_TO_REPEAT: Record<LoopMode, QueueRepeatMode> = {
  off: QueueRepeatMode.OFF,
  track: QueueRepeatMode.TRACK,
  queue: QueueRepeatMode.QUEUE,
};

export function repeatModeName(mode: QueueRepeatMode): LoopMode {
  switch (mode) {
    case QueueRepeatMode.TRACK:
      return 'track';
    case QueueRepeatMode.QUEUE:
      return 'queue';
    default:
      return 'off';
  }
}

export function nextLoopMode(mode: QueueRepeatMode): QueueRepeatMode {
  switch (mode) {
    case QueueRepeatMode.OFF:
      return QueueRepeatMode.TRACK;
    case QueueRepeatMode.TRACK:
      return QueueRepeatMode.QUEUE;
    default:
      return QueueRepeatMode.OFF;
  }
}
