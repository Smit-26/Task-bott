// Register slash commands with Discord.
// Usage: node src/scripts/deployCommands.js
// Set DISCORD_GUILD_ID to scope to a guild (instant); leave empty to deploy globally (~1h propagation).

const path = require('path');
const fs = require('fs');
const { REST, Routes } = require('discord.js');
const config = require('../config');
const logger = require('../utils/logger');

async function main() {
  const cmds = [];
  const dir = path.join(__dirname, '..', 'commands');
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    const c = require(path.join(dir, f));
    if (c?.data) cmds.push(c.data.toJSON());
  }

  const rest = new REST({ version: '10' }).setToken(config.discord.token);
  if (config.discord.guildId) {
    await rest.put(
      Routes.applicationGuildCommands(config.discord.clientId, config.discord.guildId),
      { body: cmds }
    );
    logger.info({ count: cmds.length, guild: config.discord.guildId }, 'guild commands deployed');
  } else {
    await rest.put(Routes.applicationCommands(config.discord.clientId), { body: cmds });
    logger.info({ count: cmds.length }, 'global commands deployed');
  }
}

main().catch((err) => { logger.error({ err }, 'deploy failed'); process.exit(1); });
