import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import type { Command } from './types.js';
import { getControllableQueue } from '../util/queue-guard.js';

export const jump: Command = {
  data: new SlashCommandBuilder()
    .setName('jump')
    .setDescription('Jump to a queue position (tracks before it are dropped)')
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
    const target = guard.queue.tracks.at(position - 1);
    guard.queue.node.skipTo(position - 1);
    await interaction.reply(`⤵️ Jumped to **${target?.title ?? `position ${position}`}**.`);
  },
};
