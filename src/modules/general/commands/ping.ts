import { availableParallelism, type as osType } from "node:os";
import { performance } from "node:perf_hooks";
import { SlashCommandBuilder, version as discordVersion } from "discord.js";
import type { Command } from "../../../discord/command.js";
import { createEmbed } from "../../../helpers/create-embed.js";
import { createHelpButton } from "../../help/help-button.js";

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor(seconds / 3_600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;

  if (days) return `${days}d ${hours}h ${minutes}m`;
  if (hours) return `${hours}h ${minutes}m`;
  if (minutes) return `${minutes}m ${Math.floor(seconds) % 60}s`;
  return `${Math.floor(seconds)}s`;
}

export const pingCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("ping")
    .setDescription("Check if Cino Bot is online."),
  example: "/ping",
  async execute(interaction) {
    const start = performance.now();
    await interaction.deferReply();
    const responseLatency = Math.round(performance.now() - start);

    const { client } = interaction;
    const gatewayLatency = client.ws.ping;
    const operatingSystem = osType().replace("Windows_NT", "Windows").replace("Darwin", "macOS");
    const memoryMiB = process.memoryUsage.rss() / 1_048_576;
    const embed = createEmbed("🏓 Pong!")
      .setThumbnail(client.user.displayAvatarURL())
      .addFields(
        { name: "Gateway latency", value: gatewayLatency >= 0 ? `${Math.round(gatewayLatency)} ms` : "Unavailable", inline: true },
        { name: "Discord API latency", value: `${responseLatency} ms`, inline: true },
        { name: "Process uptime", value: formatUptime(process.uptime()), inline: true },
        { name: "Operating system", value: `${operatingSystem} · ${process.arch}`, inline: true },
        { name: "Node.js", value: process.version, inline: true },
        { name: "discord.js", value: `v${discordVersion}`, inline: true },
        { name: "Process memory", value: `${memoryMiB.toFixed(1)} MiB RSS`, inline: true },
        { name: "Logical CPUs available", value: availableParallelism().toString(), inline: true },
        { name: "Connected servers", value: client.guilds.cache.size.toLocaleString("en-US"), inline: true },
      )
      .setTimestamp();

    await interaction.editReply({
      embeds: [embed],
      components: [createHelpButton()],
    });
  },
};
