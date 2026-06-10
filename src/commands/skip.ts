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
