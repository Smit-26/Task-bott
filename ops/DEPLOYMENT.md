# Deployment

## 1. Discord setup
- Create Discord application + bot at https://discord.com/developers/applications
- Enable intents: Server Members, Message Content (only if needed — bot does not require it)
- Invite URL scopes: `bot`, `applications.commands`
- Permissions: Manage Channels, View Channels, Send Messages, Embed Links, Read Message History, Mention Everyone (only if pinging roles), Use Slash Commands
- Copy bot token → `.env` `DISCORD_TOKEN`
- Copy application ID → `DISCORD_CLIENT_ID`
- Copy guild (server) ID → `DISCORD_GUILD_ID` (instant command registration)
- Create roles: verified, mod, admin → IDs into `.env`
- Create channels: task broadcast, log, ticket category → IDs into `.env`

## 2. MongoDB
- Local: `docker run -d -p 27017:27017 mongo:7`
- Cloud: MongoDB Atlas free tier
- Set `MONGO_URI`. Replica set recommended for production (enables transactions if ever needed).

## 3. Google Sheets
- GCP Console → IAM → Service Accounts → Create
- Keys → Add Key → JSON. Take `client_email` + `private_key`.
- Share target sheet with `client_email` as Editor.
- Set `GOOGLE_SHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY` (escape newlines as `\n`).

## 4. Bot deployment
```bash
npm install
npm run deploy:commands        # one-time, when commands change
npm start                      # foreground

# PM2
npm i -g pm2
pm2 start ops/ecosystem.config.js
pm2 save

# Docker
docker build -f ops/Dockerfile -t reddit-task-bot .
docker run -d --env-file .env --name bot reddit-task-bot
```

## 5. Sheet formatting (manual once)
- Freeze row 1
- Conditional formatting on column M (Live Status): green=live, red=removed, gray=filtered
- Conditional formatting on column N (Payment Status): green=paid, yellow=pending, gray=unpayable
- Add filters on header row

## 6. Health
- Logs: `pm2 logs reddit-task-bot`
- Cron jobs run every minute (claim/task expiry) and every 5 min (sheet retry)

## 7. Backups
- Mongo: `mongodump --uri="$MONGO_URI" --out=/backups/$(date +%F)`
- Sheets: File → Version history is automatic.
