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
    meta.nowPlayingMessage = await interaction.fetchReply().catch(() => undefined);
  },
};
