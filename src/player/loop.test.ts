import { describe, expect, it } from 'vitest';
import { QueueRepeatMode } from 'discord-player';
import { LOOP_MODE_TO_REPEAT, nextLoopMode, repeatModeName } from './loop.js';

describe('repeatModeName', () => {
  it('maps repeat modes to names', () => {
    expect(repeatModeName(QueueRepeatMode.OFF)).toBe('off');
    expect(repeatModeName(QueueRepeatMode.TRACK)).toBe('track');
    expect(repeatModeName(QueueRepeatMode.QUEUE)).toBe('queue');
  });
});

describe('LOOP_MODE_TO_REPEAT', () => {
  it('maps names back to repeat modes', () => {
    expect(LOOP_MODE_TO_REPEAT.off).toBe(QueueRepeatMode.OFF);
    expect(LOOP_MODE_TO_REPEAT.track).toBe(QueueRepeatMode.TRACK);
    expect(LOOP_MODE_TO_REPEAT.queue).toBe(QueueRepeatMode.QUEUE);
  });
});

describe('nextLoopMode', () => {
  it('cycles off -> track -> queue -> off', () => {
    expect(nextLoopMode(QueueRepeatMode.OFF)).toBe(QueueRepeatMode.TRACK);
    expect(nextLoopMode(QueueRepeatMode.TRACK)).toBe(QueueRepeatMode.QUEUE);
    expect(nextLoopMode(QueueRepeatMode.QUEUE)).toBe(QueueRepeatMode.OFF);
  });
});
