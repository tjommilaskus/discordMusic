export interface Config {
  token: string;
  clientId: string;
  guildId: string | undefined;
  idleTimeoutMs: number;
}

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const token = env.DISCORD_TOKEN;
  if (!token) throw new Error('DISCORD_TOKEN is required');
  const clientId = env.DISCORD_CLIENT_ID;
  if (!clientId) throw new Error('DISCORD_CLIENT_ID is required');

  let idleTimeoutMs = 300_000;
  if (env.IDLE_TIMEOUT_MS) {
    idleTimeoutMs = Number(env.IDLE_TIMEOUT_MS);
    if (!Number.isFinite(idleTimeoutMs) || idleTimeoutMs < 0) {
      throw new Error('IDLE_TIMEOUT_MS must be a non-negative number of milliseconds');
    }
  }

  return { token, clientId, guildId: env.GUILD_ID || undefined, idleTimeoutMs };
}

let cached: Config | undefined;

/** Lazy singleton for runtime use; tests should call loadConfig() directly. */
export function getConfig(): Config {
  cached ??= loadConfig();
  return cached;
}
