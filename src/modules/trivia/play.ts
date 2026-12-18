import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, InteractionContextType, MessageFlags, SlashCommandBuilder,
  type ButtonInteraction, type ChatInputCommandInteraction,
} from "discord.js";
import type { Command } from "../../discord/command.js";
import { createEmbed } from "../../helpers/create-embed.js";
import { triviaPoints, type TriviaStore } from "./store.js";
import { renderQuestion } from "./trivia.js";

export const playPrefix = "cino:play-trivia:";

async function play(interaction: ChatInputCommandInteraction | ButtonInteraction, store: TriviaStore) {
  const active = await store.play(interaction.user.id, interaction.id);
  if (!active) {
    await interaction.editReply({ content: "You’ve completed every available question. Check back for new ones.", embeds: [], components: [] });
    return;
  }
  const question = renderQuestion(active, `${playPrefix}${interaction.user.id}:${active.token}`, "Trivia",
    `One attempt · **${triviaPoints} trivia points** for a correct answer`, "Play your own round with /trivia play");
  question.embeds[0]!.setAuthor({ name: interaction.user.username, iconURL: interaction.user.displayAvatarURL() });
  await interaction.editReply({ ...question, content: null });
}

export async function handlePlayButton(interaction: ButtonInteraction, store?: TriviaStore) {
  if (!store || !interaction.guildId || interaction.user.bot) {
    await interaction.reply({ content: "Trivia is unavailable here.", flags: MessageFlags.Ephemeral });
    return;
  }
  const [playerId, action, answer] = interaction.customId.slice(playPrefix.length).split(":");
  if (playerId !== interaction.user.id) {
    await interaction.reply({ content: "This is another member’s game. Start yours with /trivia play.", flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferUpdate();
  if (action === "next") return play(interaction, store);
  const choice = Number(answer);
  const prior = action && /^[0-3]$/.test(answer ?? "") ? await store.submit(playerId, action, choice) : null;
  if (!prior?.active) {
    await interaction.followUp({ content: "This question was already answered. Use /trivia play to continue.", flags: MessageFlags.Ephemeral });
    return;
  }
  const correct = prior.active.correct === choice;
  const earned = correct ? triviaPoints : 0;
  const embed = createEmbed(correct ? `Correct! +${earned} trivia points` : "Incorrect")
    .setAuthor({ name: interaction.user.username, iconURL: interaction.user.displayAvatarURL() })
    .setDescription(`${prior.active.prompt}\n\n**Answer:** ${prior.active.choices[prior.active.correct]}`)
    .setFooter({ text: `Total · ${prior.points + earned} trivia points` });
  await interaction.editReply({ embeds: [embed], components: [
    new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder().setStyle(ButtonStyle.Primary).setLabel("Next question").setCustomId(`${playPrefix}${playerId}:next`),
    ),
  ] });
}

export const triviaCommand: Command<TriviaStore> = {
  data: new SlashCommandBuilder().setContexts(InteractionContextType.Guild).setName("trivia").setDescription("Play movie and TV trivia for points.")
    .addSubcommand(sub => sub.setName("play").setDescription("Start or resume a public question worth 10 trivia points."))
    .addSubcommand(sub => sub.setName("stats").setDescription("View your trivia points and answer counts."))
    .addSubcommand(sub => sub.setName("leaderboard").setDescription("See the top ten players by trivia points.")),
  example: "/trivia play",
  async execute(interaction, store) {
    const action = interaction.options.getSubcommand();
    await interaction.deferReply();
    if (action === "play") return play(interaction, store);
    const embed = createEmbed("Trivia leaderboard");
    if (action === "stats") {
      const player = await store.player(interaction.user.id);
      embed.setTitle("Your trivia record").setDescription(`<@${interaction.user.id}>`).addFields(
        { name: "Answered", value: String(player?.answered ?? 0), inline: true },
        { name: "Correct", value: String(player?.correct ?? 0), inline: true },
        { name: "Trivia points", value: String(player?.points ?? 0), inline: true },
      );
    } else {
      const leaders = await store.topPlayers();
      embed.setDescription(leaders.map((p, i) =>
        `**${i + 1}.** <@${p._id}> · **${p.points} pts** · ${p.correct}/${p.answered} correct`
      ).join("\n") || "No answers yet. Start with /trivia play.");
    }
    await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
  },
};
