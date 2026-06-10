import type { GuildTextBasedChannel, Message } from 'discord.js';
import type { GuildQueue, Player } from 'discord-player';
import { buildNowPlayingEmbed, trackToInfo } from './embeds.js';
import { buildPlayerButtons } from './buttons.js';
import { repeatModeName } from './loop.js';

export interface QueueMetadata {
  channel: GuildTextBasedChannel;
  nowPlayingMessage?: Message;
  /** Set when playback was stopped explicitly, to suppress the queue-finished notice. */
  stopped?: boolean;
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
    console.error(`Player error in guild ${queue.guild.id} on "${track.title}" (${track.url}):`, error);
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
    // Insurance against a stop racing a near-finished track; queue.delete()
    // normally destroys the queue without firing this event.
    if (meta.stopped) return;
    await meta.channel.send('✅ Queue finished.').catch(() => {});
  });

  player.events.on('emptyChannel', async (queue) => {
    const meta = queueMetadata(queue);
    await disableNowPlayingMessage(meta);
    await meta.channel.send('👋 Left voice — everyone was gone.').catch(() => {});
  });
}
