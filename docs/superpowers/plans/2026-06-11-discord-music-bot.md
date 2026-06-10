# Discord Music Bot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A TypeScript Discord music bot that finds songs via YouTube/Spotify (audio always streams from YouTube), with a button-driven now-playing embed, autocomplete search, and full queue management, deployed as a single Docker container.

**Architecture:** One Node.js 22 process. discord.js v14 handles the gateway and interactions; discord-player v7 owns voice connections, per-guild queues, and track resolution (YoutubeiExtractor for YouTube streaming, @discord-player/extractor for Spotify link/metadata resolution). UI builders (embeds, buttons) are pure functions over plain data so they're unit-testable without Discord.

**Tech Stack:** TypeScript (ESM, NodeNext), discord.js v14, discord-player v7, discord-player-youtubei, @discord-player/extractor, vitest, Docker.

**Spec:** `docs/superpowers/specs/2026-06-11-discord-music-bot-design.md`

---

## File map

| File | Responsibility |
|---|---|
| `src/config.ts` | Env validation; only module reading `process.env` |
| `src/util/format.ts` | Text helpers (`truncate`) |
| `src/util/voice.ts` | Pure voice-channel access check |
| `src/util/queue-guard.ts` | Shared "get queue + voice guard" for commands/buttons |
| `src/player/embeds.ts` | Now-playing + queue embed builders (pure), `trackToInfo` adapter |
| `src/player/buttons.ts` | Button IDs + row builders (pure) |
| `src/player/loop.ts` | Loop-mode mapping/cycling |
| `src/player/events.ts` | discord-player event handlers, now-playing message lifecycle |
| `src/player/handlers.ts` | Button interaction dispatch |
| `src/commands/types.ts` | `Command` interface |
| `src/commands/index.ts` | Command registry |
| `src/commands/*.ts` | One file per slash command |
| `src/index.ts` | Bootstrap: client, player, extractors, interaction routing |
| `scripts/deploy-commands.ts` | Registers slash commands with Discord |
| `deploy/Dockerfile`, `.dockerignore` | Container build |
| `README.md` | Setup + deploy instructions |

Notes that apply to every task:

- ESM project: all relative imports use `.js` extensions (`./config.js`), even though sources are `.ts`. `tsx` and `tsc` (NodeNext) both resolve this.
- Run all commands from the repo root `/Users/tjommi/Developer/discordbot`.
- discord-player v7's `useQueue`/`useMainPlayer` are global hooks that work once the `Player` singleton exists; they need no imports of the bot instance.

---

### Task 1: Project scaffolding

**Files:**
- Create: `package.json`, `tsconfig.json`, `.gitignore`, `.env.example`

- [ ] **Step 1: Write `package.json`**

```json
{
  "name": "discord-music-bot",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "engines": { "node": ">=22" },
  "scripts": {
    "build": "tsc",
    "start": "node dist/index.js",
    "dev": "tsx src/index.ts",
    "deploy-commands": "tsx scripts/deploy-commands.ts",
    "test": "vitest run --passWithNoTests",
    "typecheck": "tsc --noEmit"
  }
}
```

- [ ] **Step 2: Install dependencies**

Run:
```bash
npm install discord.js discord-player @discord-player/extractor discord-player-youtubei ffmpeg-static dotenv
npm install -D typescript tsx vitest @types/node
```
Expected: both succeed with no `ERESOLVE` errors. If `discord-player-youtubei` complains about a peer-dependency version of `discord-player`, install the versions it asks for — these two must be compatible.

- [ ] **Step 3: Write `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true
  },
  "include": ["src"]
}
```

- [ ] **Step 4: Write `.gitignore`**

```
node_modules/
dist/
.env
```

- [ ] **Step 5: Write `.env.example`**

```
DISCORD_TOKEN=your-bot-token
DISCORD_CLIENT_ID=your-application-id
# Optional: register commands to one guild for instant updates (dev). Leave empty for global.
GUILD_ID=
# Optional: ms to wait before leaving an idle/empty voice channel. Default 300000 (5 min).
IDLE_TIMEOUT_MS=
```

- [ ] **Step 6: Verify test runner works**

Run: `npm test`
Expected: exits 0 ("No test files found" is fine — `--passWithNoTests`).

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json tsconfig.json .gitignore .env.example
git commit -m "chore: scaffold TypeScript project with discord.js + discord-player"
```

---

### Task 2: Config loading

**Files:**
- Create: `src/config.ts`
- Test: `src/config.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/config.test.ts`:
```ts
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/config.test.ts`
Expected: FAIL — cannot find module `./config.js`.

- [ ] **Step 3: Write `src/config.ts`**

```ts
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/config.test.ts`
Expected: 5 passed.

- [ ] **Step 5: Commit**

```bash
git add src/config.ts src/config.test.ts
git commit -m "feat: add env config loading with validation"
```

---

### Task 3: Format helper

**Files:**
- Create: `src/util/format.ts`
- Test: `src/util/format.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/util/format.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { truncate } from './format.js';

describe('truncate', () => {
  it('returns short strings unchanged', () => {
    expect(truncate('hello', 10)).toBe('hello');
  });

  it('returns strings exactly at the limit unchanged', () => {
    expect(truncate('12345', 5)).toBe('12345');
  });

  it('truncates long strings with an ellipsis, staying within the limit', () => {
    const result = truncate('123456789', 5);
    expect(result).toBe('1234…');
    expect(result.length).toBe(5);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/util/format.test.ts`
Expected: FAIL — cannot find module `./format.js`.

- [ ] **Step 3: Write `src/util/format.ts`**

```ts
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 1)}…`;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/util/format.test.ts`
Expected: 3 passed.

- [ ] **Step 5: Commit**

```bash
git add src/util/format.ts src/util/format.test.ts
git commit -m "feat: add truncate helper"
```

---

### Task 4: Voice access check

**Files:**
- Create: `src/util/voice.ts`
- Test: `src/util/voice.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/util/voice.test.ts`:
```ts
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/util/voice.test.ts`
Expected: FAIL — cannot find module `./voice.js`.

- [ ] **Step 3: Write `src/util/voice.ts`**

```ts
/**
 * Returns an error message if the user may not control playback, or null if allowed.
 * Pass null for botChannelId when the bot is not connected to voice.
 */
export function voiceAccessError(
  userChannelId: string | null,
  botChannelId: string | null,
): string | null {
  if (!userChannelId) return 'You need to be in a voice channel to use this.';
  if (botChannelId && botChannelId !== userChannelId) {
    return 'You need to be in my voice channel to control playback.';
  }
  return null;
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/util/voice.test.ts`
Expected: 4 passed.

- [ ] **Step 5: Commit**

```bash
git add src/util/voice.ts src/util/voice.test.ts
git commit -m "feat: add voice channel access check"
```

---

### Task 5: Embed builders

**Files:**
- Create: `src/player/embeds.ts`
- Test: `src/player/embeds.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/player/embeds.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import type { Track } from 'discord-player';
import {
  PAGE_SIZE,
  buildNowPlayingEmbed,
  buildQueueEmbed,
  totalQueuePages,
  trackToInfo,
  type TrackInfo,
} from './embeds.js';

const track: TrackInfo = {
  title: 'Song',
  author: 'Artist',
  url: 'https://example.com/t',
  thumbnail: 'https://example.com/i.png',
  duration: '3:45',
  requestedBy: '<@1>',
};

function makeTracks(count: number): TrackInfo[] {
  return Array.from({ length: count }, (_, i) => ({ ...track, title: `Song ${i + 1}` }));
}

describe('buildNowPlayingEmbed', () => {
  it('shows title, url, duration, requester and queue size', () => {
    const json = buildNowPlayingEmbed(track, 2, 'off').toJSON();
    expect(json.title).toBe('Song');
    expect(json.url).toBe('https://example.com/t');
    expect(json.thumbnail?.url).toBe('https://example.com/i.png');
    expect(json.fields).toEqual([
      { name: 'Duration', value: '3:45', inline: true },
      { name: 'Requested by', value: '<@1>', inline: true },
      { name: 'Up next', value: '2 tracks', inline: true },
    ]);
    expect(json.footer).toBeUndefined();
  });

  it('says Nothing when the queue is empty and omits missing thumbnails', () => {
    const json = buildNowPlayingEmbed({ ...track, thumbnail: null }, 0, 'off').toJSON();
    expect(json.fields?.[2]?.value).toBe('Nothing');
    expect(json.thumbnail).toBeUndefined();
  });

  it('shows the loop mode in the footer when looping', () => {
    const json = buildNowPlayingEmbed(track, 0, 'track').toJSON();
    expect(json.footer?.text).toBe('Loop: track');
  });
});

describe('totalQueuePages', () => {
  it('is 1 for an empty queue', () => expect(totalQueuePages(0)).toBe(1));
  it('is 1 for exactly one page', () => expect(totalQueuePages(PAGE_SIZE)).toBe(1));
  it('rounds up past a page boundary', () => expect(totalQueuePages(PAGE_SIZE + 1)).toBe(2));
});

describe('buildQueueEmbed', () => {
  it('lists numbered tracks with the current track on top', () => {
    const json = buildQueueEmbed(track, makeTracks(2), 1).toJSON();
    expect(json.description).toContain('**Now playing:** [Song](https://example.com/t)');
    expect(json.description).toContain('**1.** [Song 1](https://example.com/t)');
    expect(json.description).toContain('**2.** [Song 2](https://example.com/t)');
    expect(json.footer?.text).toBe('Page 1/1 • 2 tracks queued');
  });

  it('paginates and numbers across pages', () => {
    const json = buildQueueEmbed(track, makeTracks(PAGE_SIZE + 1), 2).toJSON();
    expect(json.description).toContain(`**${PAGE_SIZE + 1}.**`);
    expect(json.description).not.toContain('**1.**');
    expect(json.footer?.text).toBe(`Page 2/2 • ${PAGE_SIZE + 1} tracks queued`);
  });

  it('clamps out-of-range pages', () => {
    const json = buildQueueEmbed(track, makeTracks(3), 99).toJSON();
    expect(json.footer?.text).toBe('Page 1/1 • 3 tracks queued');
  });

  it('handles an empty queue', () => {
    const json = buildQueueEmbed(track, [], 1).toJSON();
    expect(json.description).toContain('The queue is empty.');
  });
});

describe('trackToInfo', () => {
  it('maps discord-player track fields', () => {
    const info = trackToInfo({
      title: 'T',
      author: 'A',
      url: 'https://u',
      thumbnail: 'https://thumb',
      duration: '1:23',
      requestedBy: { id: '42' },
    } as unknown as Track);
    expect(info).toEqual({
      title: 'T',
      author: 'A',
      url: 'https://u',
      thumbnail: 'https://thumb',
      duration: '1:23',
      requestedBy: '<@42>',
    });
  });

  it('truncates very long titles and handles missing fields', () => {
    const info = trackToInfo({
      title: 'x'.repeat(300),
      author: 'A',
      url: 'https://u',
      thumbnail: '',
      duration: '1:23',
      requestedBy: null,
    } as unknown as Track);
    expect(info.title.length).toBe(100);
    expect(info.thumbnail).toBeNull();
    expect(info.requestedBy).toBe('unknown');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/player/embeds.test.ts`
Expected: FAIL — cannot find module `./embeds.js`.

- [ ] **Step 3: Write `src/player/embeds.ts`**

```ts
import { EmbedBuilder } from 'discord.js';
import type { Track } from 'discord-player';
import { truncate } from '../util/format.js';

export type LoopMode = 'off' | 'track' | 'queue';

export interface TrackInfo {
  title: string;
  author: string;
  url: string;
  thumbnail: string | null;
  duration: string;
  requestedBy: string;
}

export const PAGE_SIZE = 10;
const EMBED_COLOR = 0x5865f2;

export function trackToInfo(track: Track): TrackInfo {
  return {
    title: truncate(track.title, 100),
    author: track.author,
    url: track.url,
    thumbnail: track.thumbnail || null,
    duration: track.duration,
    requestedBy: track.requestedBy ? `<@${track.requestedBy.id}>` : 'unknown',
  };
}

export function buildNowPlayingEmbed(
  track: TrackInfo,
  queueSize: number,
  loopMode: LoopMode,
): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setAuthor({ name: 'Now playing' })
    .setTitle(track.title)
    .setURL(track.url)
    .setDescription(`by **${track.author}**`)
    .addFields(
      { name: 'Duration', value: track.duration, inline: true },
      { name: 'Requested by', value: track.requestedBy, inline: true },
      {
        name: 'Up next',
        value: queueSize === 0 ? 'Nothing' : `${queueSize} track${queueSize === 1 ? '' : 's'}`,
        inline: true,
      },
    );
  if (track.thumbnail) embed.setThumbnail(track.thumbnail);
  if (loopMode !== 'off') embed.setFooter({ text: `Loop: ${loopMode}` });
  return embed;
}

export function totalQueuePages(trackCount: number): number {
  return Math.max(1, Math.ceil(trackCount / PAGE_SIZE));
}

export function buildQueueEmbed(
  current: TrackInfo | null,
  tracks: TrackInfo[],
  page: number,
): EmbedBuilder {
  const pages = totalQueuePages(tracks.length);
  const clamped = Math.min(Math.max(page, 1), pages);
  const start = (clamped - 1) * PAGE_SIZE;
  const lines = tracks
    .slice(start, start + PAGE_SIZE)
    .map((t, i) => `**${start + i + 1}.** [${t.title}](${t.url}) \`${t.duration}\` — ${t.requestedBy}`);

  const nowPlaying = current
    ? `**Now playing:** [${current.title}](${current.url}) \`${current.duration}\``
    : '**Now playing:** Nothing';

  return new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle('Queue')
    .setDescription([nowPlaying, '', lines.length > 0 ? lines.join('\n') : 'The queue is empty.'].join('\n'))
    .setFooter({
      text: `Page ${clamped}/${pages} • ${tracks.length} track${tracks.length === 1 ? '' : 's'} queued`,
    });
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/player/embeds.test.ts`
Expected: 12 passed.

- [ ] **Step 5: Commit**

```bash
git add src/player/embeds.ts src/player/embeds.test.ts
git commit -m "feat: add now-playing and queue embed builders"
```

---

### Task 6: Button builders

**Files:**
- Create: `src/player/buttons.ts`
- Test: `src/player/buttons.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/player/buttons.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import type { APIButtonComponentWithCustomId } from 'discord.js';
import { ButtonIds, buildPlayerButtons, buildQueueNavRow, isPlayerButton } from './buttons.js';

function buttonsOf(row: { toJSON(): { components: unknown[] } }): APIButtonComponentWithCustomId[] {
  return row.toJSON().components as APIButtonComponentWithCustomId[];
}

describe('buildPlayerButtons', () => {
  it('builds two rows: transport controls and queue', () => {
    const [row1, row2] = buildPlayerButtons(false);
    expect(buttonsOf(row1).map((b) => b.custom_id)).toEqual([
      ButtonIds.pauseResume,
      ButtonIds.skip,
      ButtonIds.stop,
      ButtonIds.shuffle,
      ButtonIds.loop,
    ]);
    expect(buttonsOf(row2).map((b) => b.custom_id)).toEqual([ButtonIds.queue]);
  });

  it('labels the first button Pause while playing and Resume while paused', () => {
    expect(buttonsOf(buildPlayerButtons(false)[0])[0].label).toBe('Pause');
    expect(buttonsOf(buildPlayerButtons(true)[0])[0].label).toBe('Resume');
  });

  it('can disable every button', () => {
    for (const row of buildPlayerButtons(false, true)) {
      for (const button of buttonsOf(row)) expect(button.disabled).toBe(true);
    }
  });
});

describe('buildQueueNavRow', () => {
  it('disables prev on the first page only', () => {
    const buttons = buttonsOf(buildQueueNavRow(1, 3));
    expect(buttons[0].disabled).toBe(true);
    expect(buttons[1].disabled).toBe(false);
  });

  it('disables next on the last page only', () => {
    const buttons = buttonsOf(buildQueueNavRow(3, 3));
    expect(buttons[0].disabled).toBe(false);
    expect(buttons[1].disabled).toBe(true);
  });

  it('encodes target pages in the custom ids', () => {
    const buttons = buttonsOf(buildQueueNavRow(2, 3));
    expect(buttons[0].custom_id).toBe(`${ButtonIds.queuePagePrefix}1`);
    expect(buttons[1].custom_id).toBe(`${ButtonIds.queuePagePrefix}3`);
  });
});

describe('isPlayerButton', () => {
  it('matches only this bot\'s player buttons', () => {
    expect(isPlayerButton(ButtonIds.skip)).toBe(true);
    expect(isPlayerButton(`${ButtonIds.queuePagePrefix}2`)).toBe(true);
    expect(isPlayerButton('something:else')).toBe(false);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/player/buttons.test.ts`
Expected: FAIL — cannot find module `./buttons.js`.

- [ ] **Step 3: Write `src/player/buttons.ts`**

```ts
import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';

export const ButtonIds = {
  pauseResume: 'player:pauseResume',
  skip: 'player:skip',
  stop: 'player:stop',
  shuffle: 'player:shuffle',
  loop: 'player:loop',
  queue: 'player:queue',
  queuePagePrefix: 'player:queuePage:',
} as const;

export function isPlayerButton(customId: string): boolean {
  return customId.startsWith('player:');
}

export function buildPlayerButtons(
  paused: boolean,
  disabled = false,
): ActionRowBuilder<ButtonBuilder>[] {
  const make = (customId: string, emoji: string, label: string, style: ButtonStyle) =>
    new ButtonBuilder()
      .setCustomId(customId)
      .setEmoji(emoji)
      .setLabel(label)
      .setStyle(style)
      .setDisabled(disabled);

  const row1 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    paused
      ? make(ButtonIds.pauseResume, '▶️', 'Resume', ButtonStyle.Success)
      : make(ButtonIds.pauseResume, '⏸️', 'Pause', ButtonStyle.Secondary),
    make(ButtonIds.skip, '⏭️', 'Skip', ButtonStyle.Secondary),
    make(ButtonIds.stop, '⏹️', 'Stop', ButtonStyle.Danger),
    make(ButtonIds.shuffle, '🔀', 'Shuffle', ButtonStyle.Secondary),
    make(ButtonIds.loop, '🔁', 'Loop', ButtonStyle.Secondary),
  );
  const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    make(ButtonIds.queue, '📜', 'Queue', ButtonStyle.Primary),
  );
  return [row1, row2];
}

export function buildQueueNavRow(page: number, totalPages: number): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`${ButtonIds.queuePagePrefix}${page - 1}`)
      .setLabel('◀ Prev')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page <= 1),
    new ButtonBuilder()
      .setCustomId(`${ButtonIds.queuePagePrefix}${page + 1}`)
      .setLabel('Next ▶')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page >= totalPages),
  );
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/player/buttons.test.ts`
Expected: 7 passed.

- [ ] **Step 5: Commit**

```bash
git add src/player/buttons.ts src/player/buttons.test.ts
git commit -m "feat: add player control and queue nav button builders"
```

---

### Task 7: Loop-mode mapping

**Files:**
- Create: `src/player/loop.ts`
- Test: `src/player/loop.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/player/loop.test.ts`:
```ts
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/player/loop.test.ts`
Expected: FAIL — cannot find module `./loop.js`.

- [ ] **Step 3: Write `src/player/loop.ts`**

```ts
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
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/player/loop.test.ts`
Expected: 3 passed.

- [ ] **Step 5: Commit**

```bash
git add src/player/loop.ts src/player/loop.test.ts
git commit -m "feat: add loop mode mapping and cycling"
```

---

### Task 8: Bot bootstrap + command registration

**Files:**
- Create: `src/commands/types.ts`, `src/commands/index.ts`, `src/player/events.ts`, `src/index.ts`, `scripts/deploy-commands.ts`

No unit tests here — this is wiring; verification is typecheck + live login.

- [ ] **Step 1: Write `src/commands/types.ts`**

```ts
import type {
  AutocompleteInteraction,
  ChatInputCommandInteraction,
  SlashCommandBuilder,
  SlashCommandOptionsOnlyBuilder,
} from 'discord.js';

export interface Command {
  data: SlashCommandBuilder | SlashCommandOptionsOnlyBuilder;
  execute(interaction: ChatInputCommandInteraction): Promise<void>;
  autocomplete?(interaction: AutocompleteInteraction): Promise<void>;
}
```

- [ ] **Step 2: Write `src/commands/index.ts`** (empty registry; commands are added in later tasks)

```ts
import type { Command } from './types.js';

export const commands: Command[] = [];
```

- [ ] **Step 3: Write `src/player/events.ts`** (message lifecycle + player event handlers)

```ts
import type { GuildTextBasedChannel, Message } from 'discord.js';
import type { GuildQueue, Player } from 'discord-player';
import { buildNowPlayingEmbed, trackToInfo } from './embeds.js';
import { buildPlayerButtons } from './buttons.js';
import { repeatModeName } from './loop.js';

export interface QueueMetadata {
  channel: GuildTextBasedChannel;
  nowPlayingMessage?: Message;
}

export function queueMetadata(queue: GuildQueue): QueueMetadata {
  return queue.metadata as QueueMetadata;
}

/** Disable the buttons on the previous now-playing message, if any. */
export async function disableNowPlayingMessage(meta: QueueMetadata): Promise<void> {
  const message = meta.nowPlayingMessage;
  meta.nowPlayingMessage = undefined;
  if (!message) return;
  await message.edit({ components: buildPlayerButtons(false, true) }).catch(() => {});
}

/** Re-render the buttons on the current now-playing message (e.g. after pause/resume). */
export async function refreshPlayerButtons(queue: GuildQueue): Promise<void> {
  const message = queueMetadata(queue).nowPlayingMessage;
  if (!message) return;
  await message.edit({ components: buildPlayerButtons(queue.node.isPaused()) }).catch(() => {});
}

export function registerPlayerEvents(player: Player): void {
  player.events.on('playerStart', async (queue, track) => {
    const meta = queueMetadata(queue);
    await disableNowPlayingMessage(meta);
    meta.nowPlayingMessage = await meta.channel
      .send({
        embeds: [buildNowPlayingEmbed(trackToInfo(track), queue.tracks.size, repeatModeName(queue.repeatMode))],
        components: buildPlayerButtons(false),
      })
      .catch(() => undefined);
  });

  player.events.on('playerError', async (queue, error, track) => {
    console.error(`Player error on "${track.title}":`, error);
    await queueMetadata(queue)
      .channel.send(`⚠️ Couldn't play **${track.title}** — skipping.`)
      .catch(() => {});
  });

  player.events.on('error', (_queue, error) => {
    console.error('Queue error:', error);
  });

  player.events.on('emptyQueue', async (queue) => {
    const meta = queueMetadata(queue);
    await disableNowPlayingMessage(meta);
    await meta.channel.send('✅ Queue finished.').catch(() => {});
  });

  player.events.on('emptyChannel', async (queue) => {
    const meta = queueMetadata(queue);
    await disableNowPlayingMessage(meta);
    await meta.channel.send('👋 Left voice — everyone was gone.').catch(() => {});
  });
}
```

- [ ] **Step 4: Write `src/index.ts`**

```ts
import 'dotenv/config';
import { Client, Events, GatewayIntentBits, MessageFlags } from 'discord.js';
import { Player } from 'discord-player';
import { YoutubeiExtractor } from 'discord-player-youtubei';
import { DefaultExtractors } from '@discord-player/extractor';
import { getConfig } from './config.js';
import { commands } from './commands/index.js';
import { registerPlayerEvents } from './player/events.js';

const config = getConfig();
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
});

const player = new Player(client);
await player.extractors.register(YoutubeiExtractor, {});
await player.extractors.loadMulti(DefaultExtractors);
registerPlayerEvents(player);

const commandMap = new Map(commands.map((command) => [command.data.name, command]));

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      await commandMap.get(interaction.commandName)?.execute(interaction);
    } else if (interaction.isAutocomplete()) {
      await commandMap.get(interaction.commandName)?.autocomplete?.(interaction);
    }
  } catch (error) {
    console.error('Interaction error:', error);
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction
        .reply({ content: 'Something went wrong.', flags: MessageFlags.Ephemeral })
        .catch(() => {});
    }
  }
});

client.once(Events.ClientReady, (readyClient) => {
  console.log(`Logged in as ${readyClient.user.tag}`);
});

await client.login(config.token);
```

- [ ] **Step 5: Write `scripts/deploy-commands.ts`**

```ts
import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { loadConfig } from '../src/config.js';
import { commands } from '../src/commands/index.js';

const config = loadConfig();
const rest = new REST().setToken(config.token);
const body = commands.map((command) => command.data.toJSON());

if (config.guildId) {
  await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body });
  console.log(`Registered ${body.length} guild command(s) in guild ${config.guildId}`);
} else {
  await rest.put(Routes.applicationCommands(config.clientId), { body });
  console.log(`Registered ${body.length} global command(s)`);
}
```

- [ ] **Step 6: Typecheck and test**

Run: `npm run typecheck && npm test`
Expected: both pass. If `player.events.on('playerStart', ...)` fails to typecheck, check discord-player v7's event names — they may need the `GuildQueueEvent` enum (`import { GuildQueueEvent } from 'discord-player'; player.events.on(GuildQueueEvent.PlayerStart, ...)`). Use whichever form compiles; apply consistently to all five events.

- [ ] **Step 7: Live verification (requires `.env`)**

If `/Users/tjommi/Developer/discordbot/.env` does not exist, SKIP this step and note in the task report that live login was not verified — the user needs to create a Discord application first (covered in the README task).

Otherwise run: `npm run dev`
Expected: `Logged in as <botname>#1234` within a few seconds; Ctrl-C to stop. If it crashes citing a missing voice encryption library, run `npm install sodium-native` and retry.

- [ ] **Step 8: Commit**

```bash
git add src/commands/types.ts src/commands/index.ts src/player/events.ts src/index.ts scripts/deploy-commands.ts
git commit -m "feat: add bot bootstrap, player events, and command deploy script"
```

---

### Task 9: /play command with autocomplete

**Files:**
- Create: `src/commands/play.ts`
- Modify: `src/commands/index.ts`

- [ ] **Step 1: Write `src/commands/play.ts`**

```ts
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { useMainPlayer } from 'discord-player';
import type { Command } from './types.js';
import { getConfig } from '../config.js';
import { truncate } from '../util/format.js';

export const play: Command = {
  data: new SlashCommandBuilder()
    .setName('play')
    .setDescription('Play a song from YouTube or Spotify')
    .addStringOption((option) =>
      option
        .setName('query')
        .setDescription('Song name, or a YouTube/Spotify track link')
        .setRequired(true)
        .setAutocomplete(true),
    ),

  async autocomplete(interaction) {
    const query = interaction.options.getFocused();
    if (query.trim().length < 2) {
      await interaction.respond([]);
      return;
    }
    try {
      const result = await useMainPlayer().search(query, { requestedBy: interaction.user });
      await interaction.respond(
        result.tracks.slice(0, 10).map((track) => ({
          name: truncate(`${track.title} — ${track.author}`, 100),
          value: truncate(track.url, 100),
        })),
      );
    } catch {
      // Autocomplete failures must be silent (spec): empty suggestions, no error.
      await interaction.respond([]).catch(() => {});
    }
  },

  async execute(interaction) {
    if (!interaction.inCachedGuild()) return;

    const voiceChannel = interaction.member.voice.channel;
    if (!voiceChannel) {
      await interaction.reply({
        content: 'You need to be in a voice channel to play music.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    const botChannelId = interaction.guild.members.me?.voice.channelId;
    if (botChannelId && botChannelId !== voiceChannel.id) {
      await interaction.reply({
        content: "I'm already playing in another voice channel.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    if (!interaction.channel) {
      await interaction.reply({
        content: 'I can only play music from a server text channel.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const query = interaction.options.getString('query', true);
    await interaction.deferReply();

    const player = useMainPlayer();
    const result = await player.search(query, { requestedBy: interaction.user });

    if (result.playlist) {
      await interaction.editReply(
        "Playlist import isn't supported — give me a single track link or search by name.",
      );
      return;
    }
    if (result.tracks.length === 0) {
      await interaction.editReply(`No results for **${query}**.`);
      return;
    }

    const track = result.tracks[0];
    const idleTimeoutMs = getConfig().idleTimeoutMs;
    try {
      await player.play(voiceChannel, track, {
        nodeOptions: {
          metadata: { channel: interaction.channel },
          leaveOnEmpty: true,
          leaveOnEmptyCooldown: idleTimeoutMs,
          leaveOnEnd: true,
          leaveOnEndCooldown: idleTimeoutMs,
          volume: 60,
        },
      });
      await interaction.editReply(
        `✅ Queued **${track.title}** by **${track.author}** \`${track.duration}\`.`,
      );
    } catch (error) {
      console.error('play failed:', error);
      await interaction.editReply("Couldn't start playback — try again.");
    }
  },
};
```

- [ ] **Step 2: Register it in `src/commands/index.ts`**

```ts
import type { Command } from './types.js';
import { play } from './play.js';

export const commands: Command[] = [play];
```

- [ ] **Step 3: Typecheck and test**

Run: `npm run typecheck && npm test`
Expected: both pass.

- [ ] **Step 4: Live smoke test (requires `.env`; SKIP with a note if absent)**

Run: `npm run deploy-commands` — expected: `Registered 1 guild command(s)...`
Then `npm run dev`, and in Discord (while in a voice channel): type `/play` and a song name — autocomplete suggestions should appear; pick one. Expected: bot joins voice, replies "✅ Queued ...", a now-playing embed with buttons appears, and audio plays.

- [ ] **Step 5: Commit**

```bash
git add src/commands/play.ts src/commands/index.ts
git commit -m "feat: add /play command with search autocomplete"
```

---

### Task 10: Queue guard + button interaction handlers

**Files:**
- Create: `src/util/queue-guard.ts`, `src/player/handlers.ts`
- Modify: `src/index.ts`

- [ ] **Step 1: Write `src/util/queue-guard.ts`**

```ts
import type { ButtonInteraction, ChatInputCommandInteraction } from 'discord.js';
import { useQueue, type GuildQueue } from 'discord-player';
import { voiceAccessError } from './voice.js';

export type GuardResult = { queue: GuildQueue } | { error: string };

/**
 * Fetch the guild's queue and verify the user may control playback
 * (something is playing, and the user is in the bot's voice channel).
 */
export function getControllableQueue(
  interaction: ChatInputCommandInteraction | ButtonInteraction,
): GuardResult {
  const queue = interaction.guildId ? useQueue(interaction.guildId) : null;
  if (!queue || !queue.currentTrack) return { error: 'Nothing is playing right now.' };

  const userChannelId = interaction.inCachedGuild()
    ? interaction.member.voice.channelId
    : null;
  const error = voiceAccessError(userChannelId, queue.channel?.id ?? null);
  if (error) return { error };

  return { queue };
}

/** Fetch the guild's queue for read-only use (no voice-channel requirement). */
export function getActiveQueue(
  interaction: ChatInputCommandInteraction | ButtonInteraction,
): GuardResult {
  const queue = interaction.guildId ? useQueue(interaction.guildId) : null;
  if (!queue || !queue.currentTrack) return { error: 'Nothing is playing right now.' };
  return { queue };
}
```

- [ ] **Step 2: Write `src/player/handlers.ts`**

```ts
import { MessageFlags, type ButtonInteraction } from 'discord.js';
import { ButtonIds, buildPlayerButtons, buildQueueNavRow } from './buttons.js';
import { buildNowPlayingEmbed, buildQueueEmbed, totalQueuePages, trackToInfo } from './embeds.js';
import { nextLoopMode, repeatModeName } from './loop.js';
import { queueMetadata } from './events.js';
import { getActiveQueue, getControllableQueue } from '../util/queue-guard.js';

export async function handlePlayerButton(interaction: ButtonInteraction): Promise<void> {
  // Queue views are read-only: no voice-channel requirement.
  if (
    interaction.customId === ButtonIds.queue ||
    interaction.customId.startsWith(ButtonIds.queuePagePrefix)
  ) {
    await handleQueueView(interaction);
    return;
  }

  const guard = getControllableQueue(interaction);
  if ('error' in guard) {
    await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
    return;
  }
  const { queue } = guard;

  switch (interaction.customId) {
    case ButtonIds.pauseResume: {
      const paused = !queue.node.isPaused();
      queue.node.setPaused(paused);
      await interaction.update({ components: buildPlayerButtons(paused) });
      return;
    }
    case ButtonIds.skip: {
      queue.node.skip();
      await interaction.deferUpdate(); // playerStart will post the next embed
      return;
    }
    case ButtonIds.stop: {
      const meta = queueMetadata(queue);
      meta.nowPlayingMessage = undefined; // this message gets disabled via update below
      queue.delete();
      await interaction.update({ components: buildPlayerButtons(false, true) });
      await interaction.followUp('⏹️ Stopped and cleared the queue.');
      return;
    }
    case ButtonIds.shuffle: {
      queue.tracks.shuffle();
      await interaction.reply({ content: '🔀 Queue shuffled.', flags: MessageFlags.Ephemeral });
      return;
    }
    case ButtonIds.loop: {
      const mode = nextLoopMode(queue.repeatMode);
      queue.setRepeatMode(mode);
      const track = queue.currentTrack;
      if (track) {
        await interaction.update({
          embeds: [buildNowPlayingEmbed(trackToInfo(track), queue.tracks.size, repeatModeName(mode))],
        });
      } else {
        await interaction.deferUpdate();
      }
      return;
    }
    default:
      await interaction.deferUpdate();
  }
}

async function handleQueueView(interaction: ButtonInteraction): Promise<void> {
  const guard = getActiveQueue(interaction);
  if ('error' in guard) {
    await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
    return;
  }
  const { queue } = guard;
  const current = queue.currentTrack ? trackToInfo(queue.currentTrack) : null;
  const tracks = queue.tracks.toArray().map(trackToInfo);
  const pages = totalQueuePages(tracks.length);

  if (interaction.customId.startsWith(ButtonIds.queuePagePrefix)) {
    const requested = Number(interaction.customId.slice(ButtonIds.queuePagePrefix.length));
    const page = Math.min(Math.max(requested, 1), pages);
    await interaction.update({
      embeds: [buildQueueEmbed(current, tracks, page)],
      components: [buildQueueNavRow(page, pages)],
    });
    return;
  }

  await interaction.reply({
    embeds: [buildQueueEmbed(current, tracks, 1)],
    components: [buildQueueNavRow(1, pages)],
    flags: MessageFlags.Ephemeral,
  });
}
```

- [ ] **Step 3: Route buttons in `src/index.ts`**

Add imports near the top:
```ts
import { isPlayerButton } from './player/buttons.js';
import { handlePlayerButton } from './player/handlers.js';
```

In the `InteractionCreate` handler, extend the if/else chain:
```ts
    if (interaction.isChatInputCommand()) {
      await commandMap.get(interaction.commandName)?.execute(interaction);
    } else if (interaction.isAutocomplete()) {
      await commandMap.get(interaction.commandName)?.autocomplete?.(interaction);
    } else if (interaction.isButton() && isPlayerButton(interaction.customId)) {
      await handlePlayerButton(interaction);
    }
```

- [ ] **Step 4: Typecheck and test**

Run: `npm run typecheck && npm test`
Expected: both pass.

- [ ] **Step 5: Live smoke test (requires `.env`; SKIP with a note if absent)**

`npm run dev`, play two songs, then click each button: Pause (flips to Resume), Skip (next embed posts), Shuffle (ephemeral confirm), Loop (footer cycles off→track→queue), Queue (ephemeral list with nav), Stop (buttons disable, confirm message).

- [ ] **Step 6: Commit**

```bash
git add src/util/queue-guard.ts src/player/handlers.ts src/index.ts
git commit -m "feat: handle player control button interactions"
```

---

### Task 11: Transport commands (skip, pause, resume, stop, nowplaying)

**Files:**
- Create: `src/commands/skip.ts`, `src/commands/pause.ts`, `src/commands/resume.ts`, `src/commands/stop.ts`, `src/commands/nowplaying.ts`
- Modify: `src/commands/index.ts`

- [ ] **Step 1: Write `src/commands/skip.ts`**

```ts
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getControllableQueue } from '../util/queue-guard.js';

export const skip: Command = {
  data: new SlashCommandBuilder().setName('skip').setDescription('Skip the current track'),
  async execute(interaction) {
    const guard = getControllableQueue(interaction);
    if ('error' in guard) {
      await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
      return;
    }
    const title = guard.queue.currentTrack?.title ?? 'current track';
    guard.queue.node.skip();
    await interaction.reply(`⏭️ Skipped **${title}**.`);
  },
};
```

- [ ] **Step 2: Write `src/commands/pause.ts`**

```ts
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getControllableQueue } from '../util/queue-guard.js';
import { refreshPlayerButtons } from '../player/events.js';

export const pause: Command = {
  data: new SlashCommandBuilder().setName('pause').setDescription('Pause playback'),
  async execute(interaction) {
    const guard = getControllableQueue(interaction);
    if ('error' in guard) {
      await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
      return;
    }
    if (guard.queue.node.isPaused()) {
      await interaction.reply({ content: 'Already paused.', flags: MessageFlags.Ephemeral });
      return;
    }
    guard.queue.node.setPaused(true);
    await refreshPlayerButtons(guard.queue);
    await interaction.reply('⏸️ Paused.');
  },
};
```

- [ ] **Step 3: Write `src/commands/resume.ts`**

```ts
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getControllableQueue } from '../util/queue-guard.js';
import { refreshPlayerButtons } from '../player/events.js';

export const resume: Command = {
  data: new SlashCommandBuilder().setName('resume').setDescription('Resume playback'),
  async execute(interaction) {
    const guard = getControllableQueue(interaction);
    if ('error' in guard) {
      await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
      return;
    }
    if (!guard.queue.node.isPaused()) {
      await interaction.reply({ content: "Playback isn't paused.", flags: MessageFlags.Ephemeral });
      return;
    }
    guard.queue.node.setPaused(false);
    await refreshPlayerButtons(guard.queue);
    await interaction.reply('▶️ Resumed.');
  },
};
```

- [ ] **Step 4: Write `src/commands/stop.ts`**

```ts
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getControllableQueue } from '../util/queue-guard.js';
import { disableNowPlayingMessage, queueMetadata } from '../player/events.js';

export const stop: Command = {
  data: new SlashCommandBuilder()
    .setName('stop')
    .setDescription('Stop playback, clear the queue, and leave voice'),
  async execute(interaction) {
    const guard = getControllableQueue(interaction);
    if ('error' in guard) {
      await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
      return;
    }
    const meta = queueMetadata(guard.queue);
    guard.queue.delete();
    await disableNowPlayingMessage(meta);
    await interaction.reply('⏹️ Stopped and cleared the queue.');
  },
};
```

- [ ] **Step 5: Write `src/commands/nowplaying.ts`**

```ts
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getActiveQueue } from '../util/queue-guard.js';
import { buildNowPlayingEmbed, trackToInfo } from '../player/embeds.js';
import { buildPlayerButtons } from '../player/buttons.js';
import { repeatModeName } from '../player/loop.js';
import { disableNowPlayingMessage, queueMetadata } from '../player/events.js';

export const nowplaying: Command = {
  data: new SlashCommandBuilder()
    .setName('nowplaying')
    .setDescription('Re-post the player message'),
  async execute(interaction) {
    const guard = getActiveQueue(interaction);
    if ('error' in guard) {
      await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
      return;
    }
    const { queue } = guard;
    const track = queue.currentTrack;
    if (!track) {
      await interaction.reply({ content: 'Nothing is playing right now.', flags: MessageFlags.Ephemeral });
      return;
    }
    const meta = queueMetadata(queue);
    await disableNowPlayingMessage(meta);
    await interaction.reply({
      embeds: [buildNowPlayingEmbed(trackToInfo(track), queue.tracks.size, repeatModeName(queue.repeatMode))],
      components: buildPlayerButtons(queue.node.isPaused()),
    });
    meta.nowPlayingMessage = await interaction.fetchReply();
  },
};
```

- [ ] **Step 6: Register all five in `src/commands/index.ts`**

```ts
import type { Command } from './types.js';
import { play } from './play.js';
import { skip } from './skip.js';
import { pause } from './pause.js';
import { resume } from './resume.js';
import { stop } from './stop.js';
import { nowplaying } from './nowplaying.js';

export const commands: Command[] = [play, skip, pause, resume, stop, nowplaying];
```

- [ ] **Step 7: Typecheck and test**

Run: `npm run typecheck && npm test`
Expected: both pass.

- [ ] **Step 8: Live smoke test (requires `.env`; SKIP with a note if absent)**

`npm run deploy-commands`, then `npm run dev`. Verify `/skip`, `/pause` (player buttons flip to Resume), `/resume`, `/nowplaying` (old embed's buttons disable, new one posts), `/stop` (leaves voice). Also verify a user *outside* the voice channel gets an ephemeral error for `/skip`.

- [ ] **Step 9: Commit**

```bash
git add src/commands/
git commit -m "feat: add skip, pause, resume, stop, and nowplaying commands"
```

---

### Task 12: Queue commands (queue, shuffle, loop)

**Files:**
- Create: `src/commands/queue.ts`, `src/commands/shuffle.ts`, `src/commands/loop.ts`
- Modify: `src/commands/index.ts`

- [ ] **Step 1: Write `src/commands/queue.ts`**

```ts
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getActiveQueue } from '../util/queue-guard.js';
import { buildQueueEmbed, totalQueuePages, trackToInfo } from '../player/embeds.js';
import { buildQueueNavRow } from '../player/buttons.js';

export const queue: Command = {
  data: new SlashCommandBuilder()
    .setName('queue')
    .setDescription('Show the queue')
    .addIntegerOption((option) =>
      option.setName('page').setDescription('Page number').setMinValue(1),
    ),
  async execute(interaction) {
    const guard = getActiveQueue(interaction);
    if ('error' in guard) {
      await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
      return;
    }
    const current = guard.queue.currentTrack ? trackToInfo(guard.queue.currentTrack) : null;
    const tracks = guard.queue.tracks.toArray().map(trackToInfo);
    const pages = totalQueuePages(tracks.length);
    const page = Math.min(interaction.options.getInteger('page') ?? 1, pages);
    await interaction.reply({
      embeds: [buildQueueEmbed(current, tracks, page)],
      components: [buildQueueNavRow(page, pages)],
    });
  },
};
```

- [ ] **Step 2: Write `src/commands/shuffle.ts`**

```ts
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getControllableQueue } from '../util/queue-guard.js';

export const shuffle: Command = {
  data: new SlashCommandBuilder().setName('shuffle').setDescription('Shuffle the queue'),
  async execute(interaction) {
    const guard = getControllableQueue(interaction);
    if ('error' in guard) {
      await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
      return;
    }
    if (guard.queue.tracks.size < 2) {
      await interaction.reply({ content: 'Not enough tracks to shuffle.', flags: MessageFlags.Ephemeral });
      return;
    }
    guard.queue.tracks.shuffle();
    await interaction.reply(`🔀 Shuffled ${guard.queue.tracks.size} tracks.`);
  },
};
```

- [ ] **Step 3: Write `src/commands/loop.ts`**

```ts
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getControllableQueue } from '../util/queue-guard.js';
import { LOOP_MODE_TO_REPEAT } from '../player/loop.js';
import type { LoopMode } from '../player/embeds.js';

export const loop: Command = {
  data: new SlashCommandBuilder()
    .setName('loop')
    .setDescription('Set the loop mode')
    .addStringOption((option) =>
      option
        .setName('mode')
        .setDescription('What to loop')
        .setRequired(true)
        .addChoices(
          { name: 'off', value: 'off' },
          { name: 'track', value: 'track' },
          { name: 'queue', value: 'queue' },
        ),
    ),
  async execute(interaction) {
    const guard = getControllableQueue(interaction);
    if ('error' in guard) {
      await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
      return;
    }
    const mode = interaction.options.getString('mode', true) as LoopMode;
    guard.queue.setRepeatMode(LOOP_MODE_TO_REPEAT[mode]);
    await interaction.reply(`🔁 Loop set to **${mode}**.`);
  },
};
```

- [ ] **Step 4: Register in `src/commands/index.ts`**

```ts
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
];
```

- [ ] **Step 5: Typecheck and test**

Run: `npm run typecheck && npm test`
Expected: both pass.

- [ ] **Step 6: Live smoke test (requires `.env`; SKIP with a note if absent)**

`npm run deploy-commands`, then `npm run dev`. Queue 12+ tracks, verify `/queue` pagination + nav buttons, `/queue page:2`, `/shuffle`, `/loop mode:track` (footer on next embed), `/loop mode:off`.

- [ ] **Step 7: Commit**

```bash
git add src/commands/
git commit -m "feat: add queue, shuffle, and loop commands"
```

---

### Task 13: Queue management commands (remove, move, jump, clear)

**Files:**
- Create: `src/commands/remove.ts`, `src/commands/move.ts`, `src/commands/jump.ts`, `src/commands/clear.ts`
- Modify: `src/commands/index.ts`

All four take 1-based positions (what users see in `/queue`) and convert to 0-based indices for discord-player.

- [ ] **Step 1: Write `src/commands/remove.ts`**

```ts
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getControllableQueue } from '../util/queue-guard.js';

export const remove: Command = {
  data: new SlashCommandBuilder()
    .setName('remove')
    .setDescription('Remove a track from the queue')
    .addIntegerOption((option) =>
      option
        .setName('position')
        .setDescription('Queue position (see /queue)')
        .setRequired(true)
        .setMinValue(1),
    ),
  async execute(interaction) {
    const guard = getControllableQueue(interaction);
    if ('error' in guard) {
      await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
      return;
    }
    const position = interaction.options.getInteger('position', true);
    if (position > guard.queue.tracks.size) {
      await interaction.reply({
        content: `There's no track at position ${position} — the queue has ${guard.queue.tracks.size} track(s).`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    const removed = guard.queue.removeTrack(position - 1);
    await interaction.reply(
      removed ? `🗑️ Removed **${removed.title}**.` : `Couldn't remove position ${position}.`,
    );
  },
};
```

- [ ] **Step 2: Write `src/commands/move.ts`**

```ts
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getControllableQueue } from '../util/queue-guard.js';

export const move: Command = {
  data: new SlashCommandBuilder()
    .setName('move')
    .setDescription('Move a track to another position in the queue')
    .addIntegerOption((option) =>
      option.setName('from').setDescription('Current position').setRequired(true).setMinValue(1),
    )
    .addIntegerOption((option) =>
      option.setName('to').setDescription('New position').setRequired(true).setMinValue(1),
    ),
  async execute(interaction) {
    const guard = getControllableQueue(interaction);
    if ('error' in guard) {
      await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
      return;
    }
    const from = interaction.options.getInteger('from', true);
    const to = interaction.options.getInteger('to', true);
    const size = guard.queue.tracks.size;
    if (from > size || to > size) {
      await interaction.reply({
        content: `Positions must be between 1 and ${size}.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    const track = guard.queue.tracks.at(from - 1);
    guard.queue.moveTrack(from - 1, to - 1);
    await interaction.reply(`↕️ Moved **${track?.title ?? 'track'}** to position ${to}.`);
  },
};
```

- [ ] **Step 3: Write `src/commands/jump.ts`**

```ts
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getControllableQueue } from '../util/queue-guard.js';

export const jump: Command = {
  data: new SlashCommandBuilder()
    .setName('jump')
    .setDescription('Jump to a queue position (tracks before it are dropped)')
    .addIntegerOption((option) =>
      option
        .setName('position')
        .setDescription('Queue position (see /queue)')
        .setRequired(true)
        .setMinValue(1),
    ),
  async execute(interaction) {
    const guard = getControllableQueue(interaction);
    if ('error' in guard) {
      await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
      return;
    }
    const position = interaction.options.getInteger('position', true);
    if (position > guard.queue.tracks.size) {
      await interaction.reply({
        content: `There's no track at position ${position} — the queue has ${guard.queue.tracks.size} track(s).`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    const target = guard.queue.tracks.at(position - 1);
    guard.queue.node.skipTo(position - 1);
    await interaction.reply(`⤵️ Jumped to **${target?.title ?? `position ${position}`}**.`);
  },
};
```

- [ ] **Step 4: Write `src/commands/clear.ts`**

```ts
import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getControllableQueue } from '../util/queue-guard.js';

export const clear: Command = {
  data: new SlashCommandBuilder()
    .setName('clear')
    .setDescription('Clear the queue (keeps the current track playing)'),
  async execute(interaction) {
    const guard = getControllableQueue(interaction);
    if ('error' in guard) {
      await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
      return;
    }
    const count = guard.queue.tracks.size;
    guard.queue.tracks.clear();
    await interaction.reply(`🧹 Cleared ${count} track(s) from the queue.`);
  },
};
```

- [ ] **Step 5: Register in `src/commands/index.ts`**

```ts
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
```

- [ ] **Step 6: Typecheck and test**

Run: `npm run typecheck && npm test`
Expected: both pass. If `queue.node.skipTo` doesn't exist in the installed discord-player version, check the `GuildQueuePlayerNode` docs/types for the jump method (`skipTo` vs `jump` — `jump` plays the track *without* dropping those before it; the spec requires the dropping variant).

- [ ] **Step 7: Live smoke test (requires `.env`; SKIP with a note if absent)**

`npm run deploy-commands`, then `npm run dev`. Queue 5 tracks; verify `/remove position:2`, `/move from:3 to:1`, `/jump position:2` (intermediates gone from `/queue`), `/clear`, and out-of-range errors for each.

- [ ] **Step 8: Commit**

```bash
git add src/commands/
git commit -m "feat: add remove, move, jump, and clear queue commands"
```

---

### Task 14: Dockerfile + README

**Files:**
- Create: `deploy/Dockerfile`, `.dockerignore`, `README.md`

- [ ] **Step 1: Write `deploy/Dockerfile`**

```dockerfile
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

FROM node:22-bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
CMD ["node", "dist/index.js"]
```

- [ ] **Step 2: Write `.dockerignore`**

```
node_modules
dist
.env
.git
docs
```

- [ ] **Step 3: Write `README.md`**

````markdown
# Discord Music Bot

A Discord music bot for personal servers. Finds songs on YouTube and Spotify
(audio streams from YouTube; Spotify links are resolved to track metadata),
with autocomplete search, a button-driven player embed, and full queue
management.

## Commands

`/play` `/skip` `/pause` `/resume` `/stop` `/nowplaying` `/queue` `/shuffle`
`/loop` `/remove` `/move` `/jump` `/clear`

The now-playing embed has buttons for pause/resume, skip, stop, shuffle, loop,
and queue view.

## Setup

1. Create an application at https://discord.com/developers/applications
2. Under **Bot**, create the bot and copy its token. No privileged intents needed.
3. Under **OAuth2 → URL Generator**, select scopes `bot` + `applications.commands`
   and bot permissions **Connect, Speak, Send Messages, Embed Links**.
   Open the generated URL to invite the bot to your server.
4. Copy `.env.example` to `.env` and fill in `DISCORD_TOKEN` and
   `DISCORD_CLIENT_ID` (the Application ID). Set `GUILD_ID` to your server's ID
   during development so command changes appear instantly.

## Run locally

```bash
npm install
npm run deploy-commands   # register slash commands (re-run when commands change)
npm run dev
```

## Run with Docker

```bash
docker build -f deploy/Dockerfile -t discord-music-bot .
docker run -d --name music-bot --restart unless-stopped --env-file .env discord-music-bot
```

Slash commands still need registering once from any machine with the repo:
`npm run deploy-commands`.

## Development

```bash
npm test            # unit tests (vitest)
npm run typecheck   # tsc --noEmit
```

If startup fails citing a missing voice encryption library, `npm install sodium-native`.
If YouTube playback starts failing after working previously, update the
extractor: `npm update discord-player-youtubei`.
````

- [ ] **Step 4: Verify the Docker build (SKIP with a note if Docker isn't available locally)**

Run: `docker build -f deploy/Dockerfile -t discord-music-bot .`
Expected: image builds successfully.

- [ ] **Step 5: Commit**

```bash
git add deploy/Dockerfile .dockerignore README.md
git commit -m "feat: add Dockerfile and README"
```

---

### Task 15: Final verification

- [ ] **Step 1: Full test suite and typecheck**

Run: `npm test && npm run typecheck && npm run build`
Expected: all pass, `dist/` produced.

- [ ] **Step 2: Full manual smoke test (requires `.env`; if absent, report which checks were skipped)**

With `npm run dev` running, verify each spec behavior:
- `/play` by search with autocomplete; `/play` with a YouTube URL; `/play` with a Spotify track URL
- `/play` with a Spotify *playlist* URL → friendly rejection
- All buttons on the player embed
- `/queue` pagination with 12+ tracks
- `/remove`, `/move`, `/jump`, `/clear`, `/shuffle`, `/loop`
- A second user outside the voice channel gets ephemeral errors on control commands
- Leave everyone out of the channel → bot leaves after the idle timeout (set `IDLE_TIMEOUT_MS=15000` temporarily to test fast)

- [ ] **Step 3: Commit any fixes**

```bash
git add -A
git commit -m "fix: address issues found in final smoke test"
```
(Skip the commit if there were no fixes.)
