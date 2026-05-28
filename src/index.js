const { Client, GatewayIntentBits, Partials, Collection } = require('discord.js');
const fs = require('fs');
const path = require('path');
const config = require('./config');
const logger = require('./utils/logger');
const { connectMongo } = require('./database/mongo');
const { startJobs } = require('./jobs');
const { initSheets } = require('./sheets/client');

async function main() {
  await connectMongo();
  await initSheets();

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessages,
    ],
    partials: [Partials.Channel],
  });

  client.commands = new Collection();
  client.cooldowns = new Collection();

  // Load commands
  const cmdDir = path.join(__dirname, 'commands');
  for (const f of fs.readdirSync(cmdDir).filter((x) => x.endsWith('.js'))) {
    const cmd = require(path.join(cmdDir, f));
    if (cmd?.data?.name) client.commands.set(cmd.data.name, cmd);
  }
  logger.info({ count: client.commands.size }, 'commands loaded');

  // Load events
  const evtDir = path.join(__dirname, 'events');
  for (const f of fs.readdirSync(evtDir).filter((x) => x.endsWith('.js'))) {
    const evt = require(path.join(evtDir, f));
    if (evt.once) client.once(evt.name, (...a) => evt.execute(...a, client));
    else client.on(evt.name, (...a) => evt.execute(...a, client));
  }

  startJobs(client);

  await client.login(config.discord.token);
}

process.on('unhandledRejection', (err) => logger.error({ err }, 'unhandledRejection'));
process.on('uncaughtException', (err) => logger.error({ err }, 'uncaughtException'));

main().catch((err) => {
  logger.error({ err }, 'fatal boot error');
  process.exit(1);
});
