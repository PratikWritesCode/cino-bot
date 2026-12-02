# Cino Bot

Cino Bot is a TypeScript Discord bot for movie and TV lookups, trailers, and regional streaming listings. Its optional **Cine Coins** economy gives each server member a wallet.

## Quick start

1. Install Node.js **24.17.0 or later**, then run `npm ci` from the project folder.
2. Create an app in the [Discord Developer Portal](https://discord.com/developers/applications). Install it in your server with the `bot` and `applications.commands` scopes. Give the bot permission to send messages and embed links.
3. Copy [`.env.example`](.env.example) to `.env` and fill in the three required values below. Keep `.env` local because it contains credentials.
4. Run `npm run register:global`, then `npm run dev`. Try `/help` in Discord. Dev mode restarts the bot when source files change.

| Environment variable | Value |
| --- | --- |
| `DISCORD_TOKEN` | The token from your Discord application's **Bot** tab |
| `DISCORD_APPLICATION_ID` | The **Application ID** from **General Information** |
| `TMDB_READ_ACCESS_TOKEN` | The [TMDB API Read Access Token](https://developer.themoviedb.org/docs/authentication-application) |
| `ECONOMY_GUILD_ID` | Optional. The Discord server ID for `/economy` |
| `MONGODB_URI` | Required when `ECONOMY_GUILD_ID` is set. The MongoDB connection string |

## Commands

| Command | What it does |
| --- | --- |
| `/help` | Browse commands by category. The **Help** button on `/ping` opens the same guide. |
| `/ping` | Check that the bot is online. |
| `/movie title:Arrival` | Show movie details, cast, a trailer, and watch listings when available. |
| `/tv title:Severance` | Show series details, cast, a trailer, and watch listings when available. |
| `/economy daily` | Claim 100 Cine Coins every 24 hours. |
| `/economy shift` | Claim 25 Cine Coins every hour. |
| `/economy balance` | Show your balance in the channel. |
| `/economy leaderboard` | See the server's ten highest balances. |

Watch listings default to India. Add a two-letter country code, such as `/movie title:Arrival region:US`, to check another country. This product uses the TMDB API but is not endorsed or certified by TMDB. Watch listings are provided by JustWatch.

## Enable Cine Coins

1. In MongoDB Atlas, create a database user with `readWrite` access to `film_cord` and allow the bot host's public IP in the project IP access list. Copy the Node.js driver URI from **Connect → Drivers**. [Atlas setup guide](https://www.mongodb.com/docs/atlas/driver-connection/)
2. Set `ECONOMY_GUILD_ID` and `MONGODB_URI` in `.env`. Run `npm run register:economy`, then restart the bot. It connects to MongoDB at startup and creates `film_cord.economy_wallets` on the first successful claim.

## Development

Run `npm run typecheck` to check TypeScript or `npm run build` followed by `npm start` to run the compiled bot. Rerun the matching registration script when a slash command definition changes. `register:global` replaces the app's global command list, and `register:economy` registers `/economy` in the configured server.

- [`src/discord/`](src/discord/) dispatches interactions and shares command definitions with the registration scripts.
- [`src/modules/`](src/modules/) groups commands by feature, and [`src/infrastructure/`](src/infrastructure/) holds the TMDB client and MongoDB connection.
- For the economy, [`commands/economy.ts`](src/modules/economy/commands/economy.ts) handles Discord replies, [`models/wallet.ts`](src/modules/economy/models/wallet.ts) defines the wallet and cooldowns, and [`database/mongo-wallet-store.ts`](src/modules/economy/database/mongo-wallet-store.ts) applies claims and reads balances in MongoDB.
