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
