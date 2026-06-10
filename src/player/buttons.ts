import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';

export const ButtonIds = {
  pauseResume: 'player:pauseResume',
  skip: 'player:skip',
  stop: 'player:stop',
  shuffle: 'player:shuffle',
  loop: 'player:loop',
  queue: 'player:queue',
  queuePagePrefix: 'player:queuePage:',
} as const;

export function isPlayerButton(customId: string): boolean {
  return customId.startsWith('player:');
}

export function buildPlayerButtons(
  paused: boolean,
  disabled = false,
): ActionRowBuilder<ButtonBuilder>[] {
  const make = (customId: string, emoji: string, label: string, style: ButtonStyle) =>
    new ButtonBuilder()
      .setCustomId(customId)
      .setEmoji(emoji)
      .setLabel(label)
      .setStyle(style)
      .setDisabled(disabled);

  const row1 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    paused
      ? make(ButtonIds.pauseResume, '▶️', 'Resume', ButtonStyle.Success)
      : make(ButtonIds.pauseResume, '⏸️', 'Pause', ButtonStyle.Secondary),
    make(ButtonIds.skip, '⏭️', 'Skip', ButtonStyle.Secondary),
    make(ButtonIds.stop, '⏹️', 'Stop', ButtonStyle.Danger),
    make(ButtonIds.shuffle, '🔀', 'Shuffle', ButtonStyle.Secondary),
    make(ButtonIds.loop, '🔁', 'Loop', ButtonStyle.Secondary),
  );
  const row2 = new ActionRowBuilder<ButtonBuilder>().addComponents(
    make(ButtonIds.queue, '📜', 'Queue', ButtonStyle.Primary),
  );
  return [row1, row2];
}

export function buildQueueNavRow(page: number, totalPages: number): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`${ButtonIds.queuePagePrefix}${page - 1}`)
      .setLabel('◀ Prev')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page <= 1),
    new ButtonBuilder()
      .setCustomId(`${ButtonIds.queuePagePrefix}${page + 1}`)
      .setLabel('Next ▶')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page >= totalPages),
  );
}
