import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { useMainPlayer } from 'discord-player';
import type { Command } from './types.js';
import { getConfig } from '../config.js';
import { truncate } from '../util/format.js';

export const play: Command = {
  data: new SlashCommandBuilder()
    .setName('play')
    .setDescription('Play a song from YouTube or Spotify')
    .addStringOption((option) =>
      option
        .setName('query')
        .setDescription('Song name, or a YouTube/Spotify track link')
        .setRequired(true)
        .setAutocomplete(true),
    ),

  async autocomplete(interaction) {
    const query = interaction.options.getFocused();
    if (query.trim().length < 2) {
      await interaction.respond([]);
      return;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const result = await useMainPlayer().search(query, { requestedBy: interaction.user as any });
      await interaction.respond(
        result.tracks.slice(0, 10).map((track) => ({
          name: truncate(`${track.title} — ${track.author}`, 100),
          value: truncate(track.url, 100),
        })),
      );
    } catch {
      // Autocomplete failures must be silent (spec): empty suggestions, no error.
      await interaction.respond([]).catch(() => {});
    }
  },

  async execute(interaction) {
    if (!interaction.inCachedGuild()) return;

    const voiceChannel = interaction.member.voice.channel;
    if (!voiceChannel) {
      await interaction.reply({
        content: 'You need to be in a voice channel to play music.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    const botChannelId = interaction.guild.members.me?.voice.channelId;
    if (botChannelId && botChannelId !== voiceChannel.id) {
      await interaction.reply({
        content: "I'm already playing in another voice channel.",
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    if (!interaction.channel) {
      await interaction.reply({
        content: 'I can only play music from a server text channel.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const query = interaction.options.getString('query', true);
    await interaction.deferReply();

    const player = useMainPlayer();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await player.search(query, { requestedBy: interaction.user as any });

    if (result.playlist) {
      await interaction.editReply(
        "Playlist import isn't supported — give me a single track link or search by name.",
      );
      return;
    }
    if (result.tracks.length === 0) {
      await interaction.editReply(`No results for **${query}**.`);
      return;
    }

    const track = result.tracks[0];
    const idleTimeoutMs = getConfig().idleTimeoutMs;
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await player.play(voiceChannel as any, track, {
        nodeOptions: {
          metadata: { channel: interaction.channel },
          leaveOnEmpty: true,
          leaveOnEmptyCooldown: idleTimeoutMs,
          leaveOnEnd: true,
          leaveOnEndCooldown: idleTimeoutMs,
          volume: 60,
        },
      });
      await interaction.editReply(
        `✅ Queued **${track.title}** by **${track.author}** \`${track.duration}\`.`,
      );
    } catch (error) {
      console.error('play failed:', error);
      await interaction.editReply("Couldn't start playback — try again.");
    }
  },
};
