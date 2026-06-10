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

The `youtube-dl-exec` dependency exists only because the extractor imports it
unconditionally; the bot streams via youtubei.js and never invokes yt-dlp. The
Docker image skips its Python check for that reason — if you ever want the
yt-dlp fallback inside the container, add `python3` to the runtime stage.
