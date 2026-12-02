type Variable =
  | "DISCORD_TOKEN"
  | "DISCORD_APPLICATION_ID"
  | "TMDB_READ_ACCESS_TOKEN"
  | "ECONOMY_GUILD_ID"
  | "MONGODB_URI";

export function optionalEnv(name: Variable): string | undefined {
  return process.env[name]?.trim() || undefined;
}

export function requireEnv(name: Variable): string {
  const value = optionalEnv(name);
  if (!value) {
    throw new Error(`Set ${name} in .env or in your environment.`);
  }
  return value;
}
