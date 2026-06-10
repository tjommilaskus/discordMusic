import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getControllableQueue } from '../util/queue-guard.js';
import { disableNowPlayingMessage, queueMetadata } from '../player/events.js';

export const stop: Command = {
  data: new SlashCommandBuilder()
    .setName('stop')
    .setDescription('Stop playback, clear the queue, and leave voice'),
  async execute(interaction) {
    const guard = getControllableQueue(interaction);
    if ('error' in guard) {
      await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
      return;
    }
    const meta = queueMetadata(guard.queue);
    meta.stopped = true;
    guard.queue.delete();
    await disableNowPlayingMessage(meta);
    await interaction.reply('⏹️ Stopped and cleared the queue.');
  },
};
