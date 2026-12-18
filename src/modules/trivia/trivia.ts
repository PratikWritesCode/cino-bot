import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, Events, MessageFlags, SlashCommandBuilder,
  time, TimestampStyles, type ButtonInteraction, type Client, type TextChannel,
} from "discord.js";
import type { Command } from "../../discord/command.js";
import { cinoFeedChannelId } from "../../discord/cino-feed.js";
import { createEmbed } from "../../helpers/create-embed.js";
import { channelId, guildId, reward, roundDay, roundStart, type Round, type TriviaStore } from "./store.js";

export const triviaPrefix = "cino:trivia:";
const dailyTriviaRoleId = "1543826500086669322";
const letters = ["A", "B", "C", "D"];

export function renderQuestion(round: Pick<Round, "choices" | "prompt">, prefix: string, title: string, rules: string, footer: string) {
  const choices = round.choices.map((choice, i) => `**${letters[i]}.** ${choice}`).join("\n");
  const embed = createEmbed(title)
    .setDescription(`**${round.prompt}**\n\n${choices}\n\n${rules}`)
    .setFooter({ text: footer });
  const buttons = new ActionRowBuilder<ButtonBuilder>().addComponents(letters.map((letter, index) =>
    new ButtonBuilder().setLabel(letter).setStyle(ButtonStyle.Primary)
      .setCustomId(`${prefix}:${index}`)));
  return { embeds: [embed], components: [buttons] };
}

function questionPost(round: Round) {
  const closes = time(new Date(roundStart(round._id + 1)), TimestampStyles.RelativeTime);
  return renderQuestion(round, `${triviaPrefix}${round._id}`, "Daily trivia",
    `One attempt · **${reward} Cine Coins** for a correct answer\nCloses ${closes}`,
    "Check your score with /dailytrivia stats");
}

async function findPost(channel: TextChannel, day: number) {
  let before: string | undefined;
  for (;;) {
    const messages = await channel.messages.fetch({ limit: 100, before, cache: false });
    const post = messages.find(message => message.author.id === channel.client.user.id &&
      message.components.some(row => row.type === 1 &&
        row.components.some(button => button.customId === `${triviaPrefix}${day}:0`)));
    if (post) return post;
    const oldest = messages.last();
    if (!oldest || oldest.createdTimestamp < roundStart(day) || messages.size < 100) return;
    before = oldest.id;
  }
}

async function publish(client: Client<true>, store: TriviaStore, day: number) {
  const channel = await client.channels.fetch(channelId);
  if (channel?.type !== ChannelType.GuildText || channel.guildId !== guildId) {
    throw new Error("Trivia channel is unavailable.");
  }
  const claim = await store.claimPost(day);
  if (claim === "exhausted") {
    console.warn("Daily trivia paused. All questions have been used. Add new questions to the bank.");
    return "exhausted";
  }
  if (!claim) return;
  const { round, retry } = claim;
  // A crash may have happened after Discord accepted the message but before MongoDB saved its ID.
  const previous = retry ? await findPost(channel, day) : undefined;
  if (roundDay(Date.now()) !== day) return;
  const message = previous ?? await channel.send({
    ...questionPost(round),
    content: `<@&${dailyTriviaRoleId}>`,
    allowedMentions: { parse: [], roles: [dailyTriviaRoleId] },
    nonce: `trivia-${day}`, enforceNonce: true,
  });
  await store.rounds.updateOne({ _id: day }, { $set: { messageId: message.id }, $unset: { leaseUntil: "" } });
}

export function scheduleTrivia(client: Client, store: TriviaStore) {
  const retryMs = 5 * 60_000;
  async function tick() {
    const now = Date.now();
    const day = roundDay(now);
    const nextRound = roundStart(day + 1);
    let complete = false;
    try {
      if (!client.isReady() || !client.guilds.cache.get(guildId)?.available) return;
      // Before the very first 8 PM, don't create a question for yesterday.
      if (now - roundStart(day) >= 4 * 3_600_000 && !await store.rounds.findOne({}, { projection: { _id: 1 } })) {
        complete = true;
        return;
      }
      const result = await publish(client, store, day);
      complete = result === "exhausted" || Boolean((await store.rounds.findOne({ _id: day }))?.messageId);
    } catch (error) {
      console.warn("Could not publish daily trivia. Will retry.", error instanceof Error ? error.message : "");
    } finally {
      const remaining = Math.max(0, nextRound - Date.now());
      setTimeout(() => void tick(), complete ? remaining : Math.min(retryMs, remaining)).unref();
    }
  }
  client.once(Events.ClientReady, () => void tick());
}

async function announceDailyWin(interaction: ButtonInteraction) {
  const feed = await interaction.guild?.channels.fetch(cinoFeedChannelId);
  if (!feed?.isSendable()) throw new Error("Cino Feed is unavailable.");
  await feed.send({
    content: `\`${interaction.user.username}\` answered Daily Trivia correctly and earned **${reward} Cine Coins**.`,
    allowedMentions: { parse: [] },
    nonce: interaction.id, enforceNonce: true,
  });
}

export async function answerTrivia(interaction: ButtonInteraction, store?: TriviaStore) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const [day, choice] = interaction.customId.slice(triviaPrefix.length).split(":").map(Number);
  if (!store || interaction.guildId !== guildId || interaction.channelId !== channelId || interaction.user.bot
    || day !== roundDay(Date.now()) || choice === undefined || !Number.isInteger(choice) || choice < 0 || choice > 3) {
    await interaction.editReply("This question is closed or unavailable.");
    return;
  }
  const round = await store.rounds.findOne({ _id: day });
  if (!round || round.messageId !== interaction.message.id) {
    await interaction.editReply("This question is unavailable. Try the latest trivia post in a moment.");
    return;
  }
  const result = await store.answer(interaction.user.id, round, choice);
  if (result === "correct") {
    void announceDailyWin(interaction).catch((error: unknown) =>
      console.warn("Could not announce Daily Trivia win.", error instanceof Error ? error.message : ""));
  }
  await interaction.editReply(result === "duplicate" ? "You’ve already answered today’s question."
    : result === "correct" ? `Correct! You earned **${reward} Cine Coins**.`
    : "Incorrect. You can try again on the next question.");
}

export const dailyTriviaCommand: Command<TriviaStore> = {
  data: new SlashCommandBuilder().setName("dailytrivia").setDescription("Daily movie and TV trivia.")
    .addSubcommand(sub => sub.setName("stats").setDescription("See how many questions you answered and got right."))
    .addSubcommand(sub => sub.setName("leaderboard").setDescription("Top ten members by correct trivia answers.")),
  example: "/dailytrivia leaderboard",
  async execute(interaction, store) {
    await interaction.deferReply();
    const embed = createEmbed("Daily trivia");
    if (interaction.options.getSubcommand() === "stats") {
      const stats = await store.stats(interaction.user.id);
      const correct = stats?.correct ?? 0;
      embed.setTitle("Your Daily Trivia record").setDescription(`<@${interaction.user.id}>`).addFields(
        { name: "Answered", value: String(stats?.answered ?? 0), inline: true },
        { name: "Correct", value: String(correct), inline: true },
        { name: "Cine Coins earned", value: String(correct * reward), inline: true },
      );
    } else {
      const leaders = await store.leaders();
      embed.setTitle("Daily Trivia leaderboard").setDescription(leaders.map(({ _id, trivia }, index) =>
        `**${index + 1}.** <@${_id}> · **${trivia!.correct}** correct out of ${trivia!.answered}`
      ).join("\n") || "No answers yet.");
    }
    embed.addFields({ name: "Daily question", value: `<#${channelId}> · 8 PM India time` });
    await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
  },
};
