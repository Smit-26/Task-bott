# Reddit Task Bot

Production Discord bot. Mod assign Reddit engagement task. User claim FCFS. Auto distribute unique content. Sheet track. Pay only live.

## Stack
Node 20+, discord.js v14, MongoDB (Mongoose), Google Sheets API, optional Redis, node-cron.

## Setup
1. `cp .env.example .env` — fill all keys.
2. Google Sheets: create service account, share sheet with service email, paste private key (escape `\n`).
3. Discord: bot needs `bot` + `applications.commands` scopes; intents Guilds, GuildMembers, GuildMessages.
4. `npm install`
5. `npm run deploy:commands`
6. `npm start`

## Project layout
```
src/
  commands/     slash commands
  events/       discord.js event handlers
  interactions/ button/select/modal handlers
  services/     business logic (claim, sheet, pay)
  models/       mongoose schemas
  database/     mongo connect
  sheets/       google sheets client
  utils/        helpers
  middleware/   guards (perm, cooldown)
  jobs/         cron (expire, retry)
  tickets/      ticket channel logic
  scripts/      one-off scripts (deployCommands)
```

## Deploy
Use PM2 or systemd. MongoDB replica set recommended for transactions. See `ops/` after init.

## Env
See `.env.example`.
