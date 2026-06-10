import 'dotenv/config';
import { Client, Events, GatewayIntentBits, MessageFlags } from 'discord.js';
import { Player } from 'discord-player';
import { YoutubeiExtractor } from 'discord-player-youtubei';
import { DefaultExtractors } from '@discord-player/extractor';
import { getConfig } from './config.js';
import { commands } from './commands/index.js';
import { registerPlayerEvents } from './player/events.js';
import { isPlayerButton } from './player/buttons.js';
import { handlePlayerButton } from './player/handlers.js';

const config = getConfig();
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
});

// Type cast required: discord-player's .d.ts resolves discord.js Client from CJS types,
// while NodeNext module resolution picks the ESM .d.mts — the runtime types are identical.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const player = new Player(client as any);
await player.extractors.register(YoutubeiExtractor, {});
await player.extractors.loadMulti(DefaultExtractors);
registerPlayerEvents(player);

const commandMap = new Map(commands.map((command) => [command.data.name, command]));

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      await commandMap.get(interaction.commandName)?.execute(interaction);
    } else if (interaction.isAutocomplete()) {
      await commandMap.get(interaction.commandName)?.autocomplete?.(interaction);
    } else if (interaction.isButton() && isPlayerButton(interaction.customId)) {
      await handlePlayerButton(interaction);
    }
  } catch (error) {
    console.error('Interaction error:', error);
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction
        .reply({ content: 'Something went wrong.', flags: MessageFlags.Ephemeral })
        .catch(() => {});
    }
  }
});

client.once(Events.ClientReady, (readyClient) => {
  console.log(`Logged in as ${readyClient.user.tag}`);
});

await client.login(config.token);
