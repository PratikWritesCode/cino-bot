# Cino Bot

Cino Bot is a TypeScript Discord bot for movie and TV lookups, trailers, regional streaming listings, and personal watchlists. Its optional **Cine Coins** economy gives each Discord user one wallet across the bot's servers.

## Quick start

1. Install Node.js **24.17.0 or later**, then run `npm ci` from the project folder.
2. Create an app in the [Discord Developer Portal](https://discord.com/developers/applications). Install it in your server with the `bot` and `applications.commands` scopes. Give the bot permission to send messages and embed links.
3. Keep production settings in `.env`, using [`.env.example`](.env.example) as a template if needed. For local testing, copy the template to `.env.test` and fill in the three required values below using the test bot's token and application ID. You can use the same TMDB token in both files. Git ignores both credential files.
4. Run `npm run register:global`, then `npm run dev`. Try `/help` in the test server. Dev mode restarts the bot when source files change.

| Environment variable | Value |
| --- | --- |
| `DISCORD_TOKEN` | The token from your Discord application's **Bot** tab |
| `DISCORD_APPLICATION_ID` | The **Application ID** from **General Information** |
| `TMDB_READ_ACCESS_TOKEN` | The [TMDB API Read Access Token](https://developer.themoviedb.org/docs/authentication-application) |
| `ECONOMY_GUILD_ID` | Discord server ID for movie hosting and for removing a legacy guild registration of `/economy`. Required when `STREAM_CHANNEL_IDS` is set. |
| `MONGODB_URI` | MongoDB connection string. Enables watchlists and the global economy. Required for movie hosting. |
| `STREAM_CHANNEL_IDS` | Optional. Comma-separated movie voice channel IDs in the configured hosting server. |
| `STREAM_TIMEZONE` | Timezone for streaming reward days. Defaults to `UTC`. |

## Commands

| Command | What it does |
| --- | --- |
| `/help` | Browse commands by category or use `command:recommend` for a specific command. The **Help** button on `/ping` opens the guide. |
| `/ping` | Check that the bot is online. |
| `/message channel:#announcements message:Movie night starts soon!` | Administrators can post plain text (2,000 characters) or set `embed:True` for an embed (4,096 characters, optional `title`). Use `\n` for line breaks. Cino needs permission to view and send messages in the channel or thread, plus Embed Links for embeds. Mentions do not ping. |
| `/serverinfo` | Show public server details and counts. The configured guild shows the theme matching its current role colors. Other servers show N/A. |
| `/movie title:Arrival` | Choose a movie by title and release year or submit the title directly. |
| `/tv title:Severance` | Choose a TV show by title and premiere year or submit the title directly. |
| `/trending` | Browse this week's top 20 trending movies on TMDB, 10 per page. Use `type:tv` for TV shows or `period:today` for daily rankings. Pick a title from the dropdown to open its details. |
| `/recommend` | Browse up to 15 movie recommendations from TMDB, five per page. Use `type:tv` for TV shows, `genre` for a genre, or `taste` for filters like `Korean mystery under two hours, no horror`. Pick a title to open its details. |
| `/favourites`, `/watching`, `/wishlist`, `/watched` | Show your list in the channel. Use the optional `user` field to view someone else's list. |
| `/wishlist add:Arrival` | Pick a movie or TV show from up to seven results and save it. All four list commands accept `add`. |
| `/economy daily` | Claim 1,000 Cine Coins every 24 hours. |
| `/economy shift` | Rotate through five movie-themed games with 60 rounds and 45 seconds per round. A win earns full job pay. A wrong answer or timeout earns 60%. Shifts are hourly and earn up to 10 XP. |
| `/economy profile` | See your balance, net worth, job, level, XP, and collection trophies. Use `user` to view another member. |
| `/economy jobs` | List studio jobs and pay. Use `user` to check another member's job unlocks. |
| `/economy job` | Choose an unlocked job. |
| `/economy balance` | Show your balance in the channel. Use `user` to view another member. |
| `/economy leaderboard [category]` | See the global top ten by Wallet, Levels, or Net Worth. Defaults to Wallet. |
| `/scavenge` | Search the Backlot for coins, props, and sealed cases every 30 seconds. |
| `/dive` | Search the Flooded Set every 30 seconds. Set `deep:true` to use a Dive Lantern. |
| `/open` | Open a sealed case for a find from its location. Use `case` to choose when you own both types. |
| `/inventory` | See your gear, loot quantities, and item values. |
| `/items` | Browse every loot item and its selling price, plus gear purchase prices. |
| `/sell item`, `/sell duplicates` | Sell a selected item or sell spare loot while keeping one of each item. |
| `/collection` | Check your Backlot and Flooded Set discoveries and unlock profile trophies. |
| `/shop` | Browse reusable gear. Use `buy` to choose an item and confirm its price. |
| `/stream profile` | See all-time, weekly, and monthly streaming points. Use `user` to view another member. |
| `/stream leaderboard` | Shows all-time and this-month points by default, ranked by all-time points. Use `period` to choose the ranking. |

Watch listings show availability in the United States. This product uses the TMDB API but is not endorsed or certified by TMDB. Watch listings are provided by JustWatch.

With `MONGODB_URI` set, **Save to list** appears on movie and TV results. A title can be in Favourites and one of Currently watching, Wishlist, or Watched. Choosing a new viewing status moves the title automatically. Lists, pickers, and save confirmations are public, and only the person who opens a menu can use its controls. Bots connected to the same MongoDB database share watchlists. On startup, the bot copies existing watchlists into `film_cord.watchlist_titles`, keyed by `userId:mediaType:tmdbId`.

### Watchlist activity

Each new announcement includes **View details**. Anyone can open the movie or show privately, watch its trailer when available and use **Save to list**. The picker and confirmation are private in this flow. A new save still creates a public activity post.

New list additions in the server containing channel `1578681132872896576` are announced there without pings. Give Cino **View Channel** and **Send Messages** there. Adding a title to another list counts as a new addition. Repeating a save to the same list does not post again.

The confirmation and announcement show how many other current server members have the same movie or show on any list. **View who** opens a private, paginated list for the person clicking it. The count on a post reflects the time of the save, while the button refreshes membership when clicked.

## Enable Cine Coins

Members start at level 1 as a Production Assistant. Each successful shift earns 10 XP, and every 30 XP adds a level until level 30. At level 30, shifts continue to earn coins. Use `/economy job` to switch to a higher-paying role after unlocking it. Your balance, job, XP, and reward cooldowns follow you across servers. Bots connected to the same MongoDB database share the economy.

| Studio job | Unlock level | Cine Coins per shift |
| --- | ---: | ---: |
| Production Assistant | 1 | 250 |
| Camera Assistant | 2 | 400 |
| Camera Operator | 4 | 650 |
| Film Editor | 7 | 1,000 |
| Cinematographer | 10 | 1,500 |
| Director | 15 | 2,250 |
| Producer | 19 | 3,000 |
| Executive Producer | 23 | 4,000 |
| Studio Executive | 27 | 5,250 |
| Studio Head | 30 | 7,000 |

1. In MongoDB Atlas, create a database user with `readWrite` access to `film_cord` and allow the bot host's public IP in the project IP access list. Copy the Node.js driver URI from **Connect → Drivers**. [Atlas setup guide](https://www.mongodb.com/docs/atlas/driver-connection/)
2. Set `MONGODB_URI` in the file for the bot you want to enable it on. Run the matching global registration command below, then start the bot. `/economy` is available in every server where the bot is installed.

When upgrading, stop bot instances that still write to guild wallets before starting the new version against the same database. On startup, it copies guild wallets from `film_cord.economy_wallets` to `film_cord.economy_global_wallets`. The import adds balances and XP across guilds, caps XP at level 30, keeps the job from the guild wallet with the most XP, and preserves the latest daily and shift cooldowns. Wallets from before job progression start at level 1 with zero XP. The original guild wallets remain in MongoDB, and restarting the bot preserves changes to the global wallets.

Keep `ECONOMY_GUILD_ID` set to the former economy server for the first global registration. The registration script removes that server's old `/economy` command so Discord shows the global command.

## Find loot and buy gear

`/scavenge` and `/dive` have separate cooldowns that follow you across servers. Each search has a 90% chance to find something and a 0.5% chance to hit its location's jackpot. Deep Dive shares the ordinary dive cooldown. Cases can contain finds exclusive to opening that location's case. Collection progress records what you've discovered, including items you sell later.

| Gear | Price | Effect |
| --- | ---: | --- |
| Prop Magnet | 500 Cine Coins | A 20% chance for an extra prop when a Backlot search finds an item. |
| Dive Lantern | 500 Cine Coins | Unlocks Deep Dive's exclusive finds. |

Net worth is your wallet balance plus the purchase value of your owned gear and the sell value of your loot. Buying gear and selling loot move value between inventory and the wallet. Existing global wallets gain inventory as players find or buy items.

## Enable movie hosting rewards

Set `STREAM_CHANNEL_IDS` to the movie voice channels in `ECONOMY_GUILD_ID`. Set `STREAM_TIMEZONE` to the server's preferred timezone, such as `Asia/Kolkata`. Run the matching guild registration script and restart the bot.

`/stream profile` and `/stream leaderboard` are registered as guild commands in `ECONOMY_GUILD_ID` only. Streaming points are stored per guild, and previously earned points count toward the totals.

Start screen sharing in a configured channel. Solo streams qualify. On stream end, Cino sums the recorded time for the day. The first 20 minutes earn 25 points, followed by 25 points per additional 15 minutes, up to 600 points per member per day. Breaks earn no time. An uninterrupted stream carries its progress across local midnight, and each milestone counts toward the day it was reached in `STREAM_TIMEZONE`.

MongoDB stores session timestamps in `stream_sessions` and finalizes session points and day totals in one transaction on close. On reconnect or restart, Cino checks active shares. A matching channel and voice session can bridge a known outage of up to five minutes. Otherwise, it closes at the recorded disconnect time when available. An open session with an unknown cutoff is retained with status `review`, and any current share starts tracking automatically.

Set `STREAM_UPDATE_CHANNEL_ID` to a text channel in `ECONOMY_GUILD_ID` to enable announcements. Give the bot **View Channel** and **Send Messages** in that channel. It announces when a stream starts and stops. The stop message includes duration and points only when that session lasted more than one hour and earned points. The weekly recap highlights up to three hosts from the most recently completed Monday–Sunday week and skips weeks with no points.

## Schedule movie nights

Set `MOVIE_NIGHT_CHANNEL_ID` to the schedule text channel in `ECONOMY_GUILD_ID`. Set `MOVIE_NIGHT_MANAGER_ROLE_ID` to the Events Team role to enable scheduling and deletion. Members can browse history with just the channel configured. The feature uses `MONGODB_URI`. Run the matching guild registration command to register `/movienight` in that server.

- `/movienight schedule` lets the Events Team select one or two movies, a date, time, timezone, voice channel, and optional streamer. **Create & Post** publishes the preview as a Discord event and an announcement. Members can open **About the Movie** for a private reply with details and links.
- `/movienight upcoming` and `/movienight past` let any member browse the events Cino created. The history labels cancellations.
- `/movienight delete` lets the Events Team cancel an upcoming event after confirmation. Cino updates the announcement and keeps the record in MongoDB.

Cino needs **View Channel**, **Send Messages**, and **Embed Links** in the schedule channel, plus **Create Events**, **View Channel**, and **Connect** in each hosting voice channel. Staff can ping the Movie Night role manually. Staff who start or manage bot-created events directly in Discord need **Manage Events** in the hosting channel.

## Trivia

With `MONGODB_URI` configured, run `npm run register:global:prod` for `/trivia` and `npm run register-guild:prod` for Film Cord's `/dailytrivia`. On-demand trivia progress and rankings are shared across servers.

- `/trivia play` opens a public question. Everyone can see the result, but only the player who started the game can answer or select **Next question**. Each correct answer earns 10 trivia points. Running the command again resumes an unanswered question, even after a restart.
- `/trivia stats` shows attempts, correct answers and points. `/trivia leaderboard` ranks the top ten by points, then fewer attempts and user ID.

Both games focus on widely watched movies and TV shows. Daily Trivia covers 64 films and 64 series, with three questions per title. The separate on-demand bank contains 64 movie questions and 64 TV questions. Each member gets each question once, with no cooldown. When a player finishes the bank, they must wait for new questions. MongoDB stores progress in `film_cord.trivia_players`. Playing does not change the Cine Coins wallet.

### Daily Trivia

Daily answer feedback stays private. Correct answers also post the player's username and reward in Cino Feed (`1578681132872896576`) without pinging them or revealing their choice. Give Cino **View Channel** and **Send Messages** there.

Film Cord (`ECONOMY_GUILD_ID=882468775922917407`) uses the existing `MONGODB_URI`. Give Cino **View Channel**, **Read Message History**, **Send Messages** and **Embed Links** in `1583376130772045864`. Only Film Cord hosts the scheduled daily question.

At 8 PM India time, Cino posts one unused movie or TV question from the 384 prompts in `src/modules/trivia/questions.ts`. Keep `trivia_rounds` permanently. Cino checks question IDs and prompt text (ignoring case, spacing and punctuation) against this history. When the bank runs out, Cino logs a warning and pauses until new questions are deployed. Members get one attempt until the next 8 PM. Feedback is private and a correct answer earns 100 Cine Coins. Expired buttons reject attempts. Restarting resumes the current round and skips missed, expired days.

- `/dailytrivia stats` shows your daily attempts, correct answers and Cine Coins earned.
- `/dailytrivia leaderboard` shows the top ten by correct daily answers. Fewer attempts break ties, then user ID.

MongoDB stores each question, shuffled choices and Discord message ID in `film_cord.trivia_rounds`. The `trivia` field in `film_cord.economy_global_wallets` tracks totals and the last attempt in the same update as the reward.

## Role colors

Edit `src/modules/role-colors/palettes.ts` and run `npm run sync:role-themes` to sync all presets to the production guild in `.env`. Each preset uses either one color per role or two for gradients. Sync replaces the colors and type for matching keys, including manual Atlas color edits, and creates missing presets. It preserves saved defaults, custom names and database-only themes.

To sync just one preset, run `npm run sync:role-themes -- christmas` (also available as `npm run update:christmas`), or substitute `neon` or `golden`. Reapply the theme in Discord with `/colortheme` to change live colors.

The administrator command `/colortheme` replies publicly. Register `/serverinfo` globally with `npm run register:global:prod`. If the configured server's role colors only partially match a theme, the embed shows **Custom or mixed**.

Run `npm run snapshot:role-colors` before changing colors. This saves the original single colors in `film_cord.role_color_roles`. Repeating the snapshot preserves existing defaults.

Run `npm run register-guild:prod` and restart the rebuilt bot. When the guild has no themes and its snapshot matches the 22 Film Cord roles, startup imports Christmas, Neon Noir and Golden Hour into `film_cord.role_color_themes`. Run `npm run seed:role-themes` to insert any missing presets without replacing edits. The [palette preview](docs/role-colors.html) shows the original presets.

Administrators can use `/colortheme` to apply a theme or restore Default from the snapshot. To add a theme, duplicate a theme document in Atlas with a new `_id`, keep its `guildId` and give it a unique lowercase `key` (letters, digits, underscores or hyphens, up to 100 characters) and display `name` (up to 100 characters). Reserve `default` for the snapshot. Set `type` to `gradient` or `single`. In `colors`, map each saved role ID to two hex colors like `["#fff4cd", "#ff394f"]` for a gradient or one like `["#fff4cd"]` for a single color. Avoid `#000000`, which clears the role color. Changes appear on the next lookup. Reapply the theme to update Discord.

Gradients require Enhanced Role Colors. Cino needs Manage Roles and a role above every role it changes, including Owner. The command checks the saved defaults and permissions before editing. If Discord interrupts the update, retry to finish or choose Default to restore the snapshot.

## Development

| Action | Test bot (`.env.test`) | Production bot (`.env` or deployment environment) |
| --- | --- | --- |
| Run the bot | `npm run dev` | `npm run build`, then `npm start` |
| Register global commands | `npm run register:global` | `npm run register:global:prod` |
| Register configured guild commands | `npm run register-guild` | `npm run register-guild:prod` |
| Register only `/movienight` in the configured guild | `npm run register-guild -- --movienight` | `npm run register-guild:prod -- --movienight` |

Test bot commands read settings exclusively from `.env.test`. Run `npm run typecheck` to check TypeScript and `npm test` to check loot, inventory, and streaming rewards. Rerun the matching registration script when a slash command definition changes. Global registration replaces the selected application's global command list.

- [`src/discord/`](src/discord/) dispatches interactions and shares command definitions with the registration scripts.
- [`src/modules/`](src/modules/) groups commands by feature, and [`src/infrastructure/`](src/infrastructure/) holds the TMDB client and MongoDB connection.
- For the economy, [`commands/economy.ts`](src/modules/economy/commands/economy.ts) handles Discord replies, [`models/wallet.ts`](src/modules/economy/models/wallet.ts) defines the wallet and cooldowns, and [`database/mongo-wallet-store.ts`](src/modules/economy/database/mongo-wallet-store.ts) applies claims and reads balances in MongoDB.
