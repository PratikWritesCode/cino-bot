import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

type Variable =
  | "DISCORD_TOKEN"
  | "DISCORD_APPLICATION_ID"
  | "TMDB_READ_ACCESS_TOKEN"
  | "ECONOMY_GUILD_ID"
  | "STREAM_CHANNEL_IDS"
  | "STREAM_UPDATE_CHANNEL_ID"
  | "STREAM_TIMEZONE"
  | "MOVIE_NIGHT_CHANNEL_ID"
  | "MOVIE_NIGHT_MANAGER_ROLE_ID"
  | "MONGODB_URI";

const testBot = process.argv.includes("--test-bot", 2);
const env = testBot ? loadTestEnv() : process.env;

function loadTestEnv() {
  try {
    return parseEnv(readFileSync(".env.test", "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      throw new Error("Copy .env.example to .env.test and fill in the test bot settings.");
    }
    throw error;
  }
}

export function optionalEnv(name: Variable): string | undefined {
  return env[name]?.trim() || undefined;
}

export function requireEnv(name: Variable): string {
  const value = optionalEnv(name);
  if (!value) {
    const location = testBot ? ".env.test" : ".env or in your environment";
    throw new Error(`Set ${name} in ${location}.`);
  }
  return value;
}
