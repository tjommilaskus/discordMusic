import type { ButtonInteraction, ChatInputCommandInteraction } from 'discord.js';
import { useQueue, type GuildQueue } from 'discord-player';
import { voiceAccessError } from './voice.js';

export type GuardResult = { queue: GuildQueue } | { error: string };

/**
 * Fetch the guild's queue and verify the user may control playback
 * (something is playing, and the user is in the bot's voice channel).
 */
export function getControllableQueue(
  interaction: ChatInputCommandInteraction | ButtonInteraction,
): GuardResult {
  const queue = interaction.guildId ? useQueue(interaction.guildId) : null;
  if (!queue || !queue.currentTrack) return { error: 'Nothing is playing right now.' };

  const userChannelId = interaction.inCachedGuild()
    ? interaction.member.voice.channelId
    : null;
  const error = voiceAccessError(userChannelId, queue.channel?.id ?? null);
  if (error) return { error };

  return { queue };
}

/** Fetch the guild's queue for read-only use (no voice-channel requirement). */
export function getActiveQueue(
  interaction: ChatInputCommandInteraction | ButtonInteraction,
): GuardResult {
  const queue = interaction.guildId ? useQueue(interaction.guildId) : null;
  if (!queue || !queue.currentTrack) return { error: 'Nothing is playing right now.' };
  return { queue };
}
