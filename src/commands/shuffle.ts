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
