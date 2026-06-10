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
