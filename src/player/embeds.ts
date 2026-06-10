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
