import { ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, type ButtonInteraction, type ChatInputCommandInteraction } from "discord.js";
import { createEmbed, embedMessage } from "../../../helpers/create-embed.js";
import { rewards } from "../models/wallet.js";
import { selectShiftGame, type GameStep, type ShiftGameName } from "./shift-challenges.js";

export const shiftGamePrefix = "cino:economy:shift:";
const gameStyles: Record<ShiftGameName, { icon: string; color: number }> = {
  "Guess the Movie": { icon: "🎬", color: 0x8b6df6 },
  "Crew Call": { icon: "🎥", color: 0x40bcca },
  "Spot the Continuity Error": { icon: "🔎", color: 0xe9924d },
  "Edit the Scene": { icon: "✂️", color: 0x679cf4 },
  "Prop Recall": { icon: "🧠", color: 0xd976ad },
};

interface ShiftRound {
  userId: string;
  stepIndex: number;
  choices: readonly string[];
  finish: (choice?: string) => void;
}

const activeRounds = new Map<string, ShiftRound>();

export async function playShiftGame(interaction: ChatInputCommandInteraction, player: string, shiftNumber: number) {
  const { name, first, solution } = selectShiftGame(player, shiftNumber);
  const { roundSeconds, basePayPercent } = rewards.shift;
  const { icon, color } = gameStyles[name];
  const title = `${icon} ${name}`;
  const instructions = `⏱️ ${roundSeconds} seconds total · Win 100% · Miss or timeout ${basePayPercent}%`;
  let deadline: number | undefined;

  async function playStep(step: GameStep, stepIndex: number) {
    const style = step.choices.length === 1 ? ButtonStyle.Primary : ButtonStyle.Secondary;
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(step.choices.map((label, index) => new ButtonBuilder()
      .setCustomId(`${shiftGamePrefix}${interaction.id}:${stepIndex}:${index}`)
      .setLabel(label)
      .setStyle(style)));
    const embed = createEmbed(title)
      .setColor(color)
      .setDescription(step.prompt)
      .setFooter({ text: first.next ? `Step ${stepIndex + 1} of 2 · ${instructions}` : instructions });
    let resolve!: (choice?: string) => void;
    const picked = new Promise<string | undefined>((done) => { resolve = done; });
    let timeout: ReturnType<typeof setTimeout> | undefined;
    function finish(choice?: string) {
      clearTimeout(timeout);
      if (activeRounds.get(interaction.id)?.finish === finish) activeRounds.delete(interaction.id);
      resolve(choice);
    }
    activeRounds.set(interaction.id, { userId: interaction.user.id, stepIndex, choices: step.choices, finish });

    try {
      await interaction.editReply({ embeds: [embed], components: [row] });
      deadline ??= Date.now() + roundSeconds * 1000;
      const remaining = deadline - Date.now();
      if (remaining <= 0) return undefined;
      timeout = setTimeout(finish, remaining);
      return await picked;
    } finally {
      finish();
    }
  }

  let step: GameStep | undefined = first;
  for (let stepIndex = 0; step; stepIndex++) {
    const choice = await playStep(step, stepIndex);
    if (choice !== step.answer) {
      const outcome = choice === undefined ? "⌛ Time’s up" : "✗ Incorrect";
      const embed = createEmbed(title)
        .setColor(0xe5a84b)
        .setDescription(`**${outcome} · ${basePayPercent}% pay**\n\nSolution: **${solution}**`);
      return { won: false, embed };
    }
    step = step.next;
  }
  const embed = createEmbed(title)
    .setColor(0x42bc89)
    .setDescription(`**✓ Correct · Full pay**\n\nSolution: **${solution}**`);
  return { won: true, embed };
}

export async function handleShiftGameButton(interaction: ButtonInteraction) {
  const [roundId = "", step = "", index = ""] = interaction.customId.slice(shiftGamePrefix.length).split(":");
  const round = activeRounds.get(roundId);
  if (!round) {
    await interaction.reply({ ...embedMessage("⌛ Shift ended", "This shift is already over."), flags: MessageFlags.Ephemeral });
    return;
  }
  if (round.userId !== interaction.user.id) {
    await interaction.reply({ ...embedMessage("🔒 Shift belongs to another player", "Use `/economy shift` to play your own round."), flags: MessageFlags.Ephemeral });
    return;
  }
  const choice = /^[0-2]$/.test(index) ? round.choices[Number(index)] : undefined;
  if (step !== String(round.stepIndex) || !choice) {
    await interaction.reply({ ...embedMessage("⌛ Step ended", "Use the current buttons to answer."), flags: MessageFlags.Ephemeral });
    return;
  }

  const acknowledgement = interaction.deferUpdate();
  round.finish(choice);
  await acknowledgement;
}
