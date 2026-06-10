# Discord Music Bot — Design

**Date:** 2026-06-11
**Status:** Approved

## Purpose

A Discord music bot for a personal server, hosted 24/7 on a VPS via Docker.
Users find songs by name (live autocomplete) or by pasting Spotify/YouTube
track URLs, and control playback through a button-driven "now playing" embed.

Spotify is a *metadata source only*: Spotify links and search results are
resolved to track info, and the audio always streams from YouTube. This is the
standard approach since Spotify's API does not permit audio streaming.

## Decisions

| Decision | Choice |
|---|---|
| Language/runtime | TypeScript, Node.js 22, discord.js v14 |
| Audio/queue engine | discord-player v7 + `discord-player-youtubei` + `@discord-player/extractor` |
| Deployment | Single Docker container on a VPS, `.env` for secrets, `--restart unless-stopped` |
| Scope | Personal server(s); no sharding, no multi-tenant concerns |
| Search UX | Slash-command autocomplete with live search suggestions |
| UI style | Now-playing embed with control buttons + slash commands |
| Out of scope | Playlist-link import, saved/named playlists, persistence (no database) |

## Commands

| Command | Behavior |
|---|---|
| `/play <query>` | Autocomplete shows live search results while typing; also accepts Spotify/YouTube track URLs. Joins the caller's voice channel and queues the track. Playlist/album URLs are rejected with a friendly "playlist import isn't supported" message. |
| `/queue [page]` | Paginated embed of upcoming tracks with prev/next buttons. |
| `/skip` | Skip the current track. |
| `/pause` / `/resume` | Pause/resume playback. |
| `/stop` | Stop playback, clear the queue, leave the channel. |
| `/shuffle` | Shuffle the queue. |
| `/loop <off\|track\|queue>` | Set loop mode. |
| `/remove <position>` | Remove a track from the queue. |
| `/move <from> <to>` | Reorder the queue. |
| `/jump <position>` | Skip ahead to a queue position; intermediate tracks are dropped from the queue. |
| `/clear` | Clear the queue (keeps current track playing). |
| `/nowplaying` | Re-post the player embed. |

## Player UI

When a track starts, the bot posts a **now-playing embed**:

- Artwork thumbnail, title/artist linked to the source URL
- Duration, requester, number of tracks remaining in queue

Two button rows beneath it:

- **Row 1:** ⏯ Pause/Resume · ⏭ Skip · ⏹ Stop · 🔀 Shuffle · 🔁 Loop (cycles off → track → queue)
- **Row 2:** 📜 Queue (opens the paginated queue view)

Behavior:

- On track change, the previous player message has its buttons disabled and a
  new embed is posted (or the existing one is edited in place when possible).
- Button presses by users not in the bot's voice channel get an ephemeral
  error reply.
- The pause button toggles its label/emoji between pause and resume states.

## Architecture

One Node.js process. discord.js handles the gateway and interactions;
discord-player owns voice connections, per-guild queues, and track resolution
through its extractor system.

```
src/
  index.ts           # client bootstrap, player init, event wiring
  config.ts          # env validation (token, client id, guild id, idle timeout)
  commands/          # one file per slash command, auto-discovered/registered
  player/
    embeds.ts        # now-playing + queue embed builders
    buttons.ts       # button row builders + button interaction handlers
    events.ts        # discord-player event handlers (start/finish/error/empty)
  util/              # shared helpers (voice-channel checks, formatting)
scripts/
  deploy-commands.ts # registers slash commands with Discord's API
deploy/
  Dockerfile         # multi-stage build (deps -> build -> slim runtime + ffmpeg)
```

Unit boundaries:

- **commands/** know nothing about embeds/buttons internals; they call
  discord-player APIs and reply with builders from `player/embeds.ts`.
- **player/** is the only place that constructs UI components or listens to
  player events.
- **config.ts** is the only module that reads `process.env`.

## Error handling

- **Track fails to stream:** post a brief notice in the player channel,
  auto-advance to the next track.
- **Autocomplete/search failure:** return empty suggestions (Discord rate
  limits make loud errors here harmful); surface a real error only on submit.
- **User not in a voice channel (or in a different one):** ephemeral error.
- **Bot left alone / queue empty:** leave voice after a configurable idle
  timeout (default 5 minutes).
- **Unhandled player errors:** logged; the bot must never crash the process on
  a playback error.

## Configuration (env vars)

| Var | Required | Purpose |
|---|---|---|
| `DISCORD_TOKEN` | yes | Bot token |
| `DISCORD_CLIENT_ID` | yes | Application ID for command registration |
| `GUILD_ID` | no | If set, commands register instantly to one guild (dev); otherwise global |
| `IDLE_TIMEOUT_MS` | no | Voice idle timeout, default 300000 |

## Testing

- **Unit (vitest):** embed/button builders (pure functions over track/queue
  data), formatting helpers, config validation.
- **Manual smoke test:** run against a test guild before deploying — play by
  search, play by Spotify link, button controls, queue commands, idle leave.
- The audio pipeline itself (discord-player) is upstream-tested; we don't
  integration-test Discord voice.

## Deployment

- Multi-stage Dockerfile: install deps → compile TS → slim Node 22 runtime
  image with ffmpeg installed.
- Run on the VPS with `docker run -d --restart unless-stopped --env-file .env`.
- Slash commands are registered by running `scripts/deploy-commands.ts` once
  per command change (documented in README).
