import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getControllableQueue } from '../util/queue-guard.js';
import { LOOP_MODE_TO_REPEAT } from '../player/loop.js';
import type { LoopMode } from '../player/embeds.js';

export const loop: Command = {
  data: new SlashCommandBuilder()
    .setName('loop')
    .setDescription('Set the loop mode')
    .addStringOption((option) =>
      option
        .setName('mode')
        .setDescription('What to loop')
        .setRequired(true)
        .addChoices(
          { name: 'off', value: 'off' },
          { name: 'track', value: 'track' },
          { name: 'queue', value: 'queue' },
        ),
    ),
  async execute(interaction) {
    const guard = getControllableQueue(interaction);
    if ('error' in guard) {
      await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
      return;
    }
    const mode = interaction.options.getString('mode', true) as LoopMode;
    guard.queue.setRepeatMode(LOOP_MODE_TO_REPEAT[mode]);
    await interaction.reply(`🔁 Loop set to **${mode}**.`);
  },
};
