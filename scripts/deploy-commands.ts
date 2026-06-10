import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { loadConfig } from '../src/config.js';
import { commands } from '../src/commands/index.js';

const config = loadConfig();
const rest = new REST().setToken(config.token);
const body = commands.map((command) => command.data.toJSON());

if (config.guildId) {
  await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body });
  console.log(`Registered ${body.length} guild command(s) in guild ${config.guildId}`);
} else {
  await rest.put(Routes.applicationCommands(config.clientId), { body });
  console.log(`Registered ${body.length} global command(s)`);
}
