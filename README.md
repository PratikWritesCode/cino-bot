# Cino Bot

Cino Bot is a TypeScript Discord bot for looking up movies and TV shows with TMDB.

| Command | What it does |
| --- | --- |
| `/help` | Posts a category menu for browsing the commands available in this server. |
| `/ping` | Checks that the bot is responding. The **Help** button posts the same guide. |
| `/movie title:Arrival` | Shows movie details, cast, a trailer, and where to watch when available. |
| `/tv title:Severance` | Shows series details, cast, a trailer, and where to watch when available. |

Watch listings default to India. Use a two-letter country code to check elsewhere, such as `/movie title:Arrival region:US`. Watch data is provided by JustWatch.

## Cine Coins economy

The economy is available in the server configured by `ECONOMY_GUILD_ID`. Each member has a separate wallet in that server.

| Command | What it does |
| --- | --- |
| `/economy daily` | Claim 100 Cine Coins every 24 hours. |
| `/economy shift` | Work a studio shift for 25 Cine Coins every hour. |
| `/economy balance` | Show your balance in the channel. |
| `/economy leaderboard` | Show the server's ten highest balances. |

1. In Atlas, create a database user with `readWrite` access to the `film_cord` database and add the bot host's public IP address to the project's IP access list. Copy the Node.js driver URI from **Connect → Drivers**. [Atlas setup guide](https://www.mongodb.com/docs/atlas/driver-connection/)
2. In `.env`, set `MONGODB_URI` to the Atlas URI and `ECONOMY_GUILD_ID` to the Discord server ID. MongoDB creates the `film_cord.economy_wallets` collection on the first successful claim.
3. Run `npm run register:economy`, then restart the bot and try `/economy daily` in that server. Run the same registration command again when the economy command definition changes.

## Local setup

1. Install Node.js 24 LTS, version 24.17.0 or later, and run `npm install` in this directory.
2. Create an application in the [Discord Developer Portal](https://discord.com/developers/applications) and install it in a test server with the `bot` and `applications.commands` scopes. Allow the bot to send messages and embeds in the channel you test in.
3. Copy `.env.example` to `.env` and fill in the bot token, application ID, and [TMDB API Read Access Token](https://developer.themoviedb.org/docs/authentication-application).
4. Run `npm run register:global` and then `npm run dev`.

`npm run typecheck` checks the TypeScript source. For a production process, run `npm run build` followed by `npm start`. Rerun `npm run register:global` whenever slash command definitions change. This replaces the app's global slash command list across its installations.

## Structure

- `src/index.ts` starts the bot and connects its dependencies.
- `src/discord/` dispatches interactions and shares a command registry with the registration script.
- `src/modules/` groups commands and their supporting code by feature.
- `src/helpers/create-embed.ts` sets shared Cino Bot embed styling.
- `src/infrastructure/tmdb/` handles TMDB requests and maps them to feature data.
- `src/infrastructure/database/mongo-client.ts` opens the MongoDB connection at startup when the economy is enabled.

### Economy module

- [`commands/economy.ts`](src/modules/economy/commands/economy.ts) defines `/economy`, calls the wallet store, and replies in Discord.
- [`models/wallet.ts`](src/modules/economy/models/wallet.ts) defines what a wallet contains and how much each reward pays. It also holds the 24-hour daily and 1-hour shift cooldowns.
- [`database/mongo-wallet-store.ts`](src/modules/economy/database/mongo-wallet-store.ts) contains the queries for the `film_cord.economy_wallets` collection. For a claim, MongoDB checks the saved cooldown and credits the balance in one update.

To follow `/economy daily`, start in `commands/economy.ts` and look for `wallets.claim()`. The cooldown value comes from `models/wallet.ts`, and `database/mongo-wallet-store.ts` applies it to the stored wallet.
