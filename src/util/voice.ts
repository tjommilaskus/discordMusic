/**
 * Returns an error message if the user may not control playback, or null if allowed.
 * Pass null for botChannelId when the bot is not connected to voice.
 */
export function voiceAccessError(
  userChannelId: string | null,
  botChannelId: string | null,
): string | null {
  if (!userChannelId) return 'You need to be in a voice channel to use this.';
  if (botChannelId && botChannelId !== userChannelId) {
    return 'You need to be in my voice channel to control playback.';
  }
  return null;
}
