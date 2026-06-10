import { describe, expect, it } from 'vitest';
import { loadConfig } from './config.js';

const validEnv = { DISCORD_TOKEN: 'token123', DISCORD_CLIENT_ID: 'client456' };

describe('loadConfig', () => {
  it('throws when DISCORD_TOKEN is missing', () => {
    expect(() => loadConfig({ DISCORD_CLIENT_ID: 'x' })).toThrow(/DISCORD_TOKEN/);
  });

  it('throws when DISCORD_CLIENT_ID is missing', () => {
    expect(() => loadConfig({ DISCORD_TOKEN: 'x' })).toThrow(/DISCORD_CLIENT_ID/);
  });

  it('applies defaults for optional values', () => {
    const config = loadConfig(validEnv);
    expect(config).toEqual({
      token: 'token123',
      clientId: 'client456',
      guildId: undefined,
      idleTimeoutMs: 300_000,
    });
  });

  it('reads optional values when present', () => {
    const config = loadConfig({ ...validEnv, GUILD_ID: 'g1', IDLE_TIMEOUT_MS: '60000' });
    expect(config.guildId).toBe('g1');
    expect(config.idleTimeoutMs).toBe(60_000);
  });

  it('rejects a non-numeric IDLE_TIMEOUT_MS', () => {
    expect(() => loadConfig({ ...validEnv, IDLE_TIMEOUT_MS: 'soon' })).toThrow(/IDLE_TIMEOUT_MS/);
  });
});
