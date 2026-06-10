import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getControllableQueue } from '../util/queue-guard.js';
import { refreshPlayerButtons } from '../player/events.js';

export const pause: Command = {
  data: new SlashCommandBuilder().setName('pause').setDescription('Pause playback'),
  async execute(interaction) {
    const guard = getControllableQueue(interaction);
    if ('error' in guard) {
      await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
      return;
    }
    if (guard.queue.node.isPaused()) {
      await interaction.reply({ content: 'Already paused.', flags: MessageFlags.Ephemeral });
      return;
    }
    guard.queue.node.setPaused(true);
    await refreshPlayerButtons(guard.queue);
    await interaction.reply('⏸️ Paused.');
  },
};
