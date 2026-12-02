import type { ChatInputCommandInteraction, SlashCommandBuilder } from "discord.js";

export interface CommandInfo {
  readonly data: Pick<SlashCommandBuilder, "name" | "description" | "toJSON">;
  readonly example: string;
}

export interface Command<Services = unknown> extends CommandInfo {
  execute(interaction: ChatInputCommandInteraction, services: Services): Promise<void>;
}
