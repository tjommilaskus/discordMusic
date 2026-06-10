import { describe, expect, it } from 'vitest';
import { voiceAccessError } from './voice.js';

describe('voiceAccessError', () => {
  it('errors when the user is not in a voice channel', () => {
    expect(voiceAccessError(null, 'bot-channel')).toMatch(/voice channel/);
  });

  it('errors when the user is in a different channel than the bot', () => {
    expect(voiceAccessError('user-channel', 'bot-channel')).toMatch(/my voice channel/);
  });

  it('passes when user and bot share a channel', () => {
    expect(voiceAccessError('same', 'same')).toBeNull();
  });

  it('passes when the bot is not in any channel yet', () => {
    expect(voiceAccessError('user-channel', null)).toBeNull();
  });
});
