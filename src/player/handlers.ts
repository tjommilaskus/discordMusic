import { MessageFlags, type ButtonInteraction } from 'discord.js';
import { ButtonIds, buildPlayerButtons, buildQueueNavRow } from './buttons.js';
import { buildNowPlayingEmbed, buildQueueEmbed, totalQueuePages, trackToInfo } from './embeds.js';
import { nextLoopMode, repeatModeName } from './loop.js';
import { queueMetadata } from './events.js';
import { getActiveQueue, getControllableQueue } from '../util/queue-guard.js';

export async function handlePlayerButton(interaction: ButtonInteraction): Promise<void> {
  // Queue views are read-only: no voice-channel requirement.
  if (
    interaction.customId === ButtonIds.queue ||
    interaction.customId.startsWith(ButtonIds.queuePagePrefix)
  ) {
    await handleQueueView(interaction);
    return;
  }

  const guard = getControllableQueue(interaction);
  if ('error' in guard) {
    await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
    return;
  }
  const { queue } = guard;

  switch (interaction.customId) {
    case ButtonIds.pauseResume: {
      const paused = !queue.node.isPaused();
      queue.node.setPaused(paused);
      await interaction.update({ components: buildPlayerButtons(paused) });
      return;
    }
    case ButtonIds.skip: {
      queue.node.skip();
      await interaction.deferUpdate(); // playerStart will post the next embed
      return;
    }
    case ButtonIds.stop: {
      const meta = queueMetadata(queue);
      meta.nowPlayingMessage = undefined; // this message gets disabled via update below
      meta.stopped = true;
      queue.delete();
      await interaction.update({ components: buildPlayerButtons(false, true) });
      await interaction.followUp('⏹️ Stopped and cleared the queue.');
      return;
    }
    case ButtonIds.shuffle: {
      queue.tracks.shuffle();
      await interaction.reply({ content: '🔀 Queue shuffled.', flags: MessageFlags.Ephemeral });
      return;
    }
    case ButtonIds.loop: {
      const mode = nextLoopMode(queue.repeatMode);
      queue.setRepeatMode(mode);
      const track = queue.currentTrack;
      if (track) {
        await interaction.update({
          embeds: [buildNowPlayingEmbed(trackToInfo(track), queue.tracks.size, repeatModeName(mode))],
        });
      } else {
        await interaction.deferUpdate();
      }
      return;
    }
    default:
      await interaction.deferUpdate();
  }
}

async function handleQueueView(interaction: ButtonInteraction): Promise<void> {
  const guard = getActiveQueue(interaction);
  if ('error' in guard) {
    await interaction.reply({ content: guard.error, flags: MessageFlags.Ephemeral });
    return;
  }
  const { queue } = guard;
  const current = queue.currentTrack ? trackToInfo(queue.currentTrack) : null;
  const tracks = queue.tracks.toArray().map(trackToInfo);
  const pages = totalQueuePages(tracks.length);

  if (interaction.customId.startsWith(ButtonIds.queuePagePrefix)) {
    const requested = Number(interaction.customId.slice(ButtonIds.queuePagePrefix.length)) || 1;
    const page = Math.min(Math.max(requested, 1), pages);
    await interaction.update({
      embeds: [buildQueueEmbed(current, tracks, page)],
      components: [buildQueueNavRow(page, pages)],
    });
    return;
  }

  await interaction.reply({
    embeds: [buildQueueEmbed(current, tracks, 1)],
    components: [buildQueueNavRow(1, pages)],
    flags: MessageFlags.Ephemeral,
  });
}
