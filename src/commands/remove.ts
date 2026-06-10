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
