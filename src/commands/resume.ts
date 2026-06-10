import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getControllableQueue } from '../util/queue-guard.js';
import { refreshPlayerButtons } from '../player/events.js';

export const resume: Command = {
  data: new SlashCommandBuilder().setName('resume').setDescription('Resume playback'),
  async execute(interaction) {
    const guard = getControllableQueue(interaction);
    if ('error' in guard) {
      await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
      return;
    }
    if (!guard.queue.node.isPaused()) {
      await interaction.reply({ content: "Playback isn't paused.", flags: MessageFlags.Ephemeral });
      return;
    }
    guard.queue.node.setPaused(false);
    await refreshPlayerButtons(guard.queue);
    await interaction.reply('▶️ Resumed.');
  },
};
