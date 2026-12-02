export const rewards = {
  daily: { amount: 100, cooldownMs: 24 * 60 * 60 * 1000 },
  shift: { amount: 25, cooldownMs: 60 * 60 * 1000 },
} as const;

export type RewardKind = keyof typeof rewards;

export interface WalletClaim {
  interactionId: string;
  amount: number;
  nextAt: Date;
}

export interface WalletDocument {
  // One wallet per Discord server and user. The key is "guildId:userId".
  _id: string;
  guildId: string;
  userId: string;
  balance: number;
  claims?: Partial<Record<RewardKind, WalletClaim>>;
}

export interface RewardRequest {
  guildId: string;
  userId: string;
  kind: RewardKind;
  interactionId: string;
  requestedAt: Date;
}

export interface RewardResult {
  amount: number;
  balance: number;
  nextAt: Date;
}

export type WalletBalance = Pick<WalletDocument, "userId" | "balance">;

export interface WalletStore {
  balance(guildId: string, userId: string): Promise<number>;
  claim(request: RewardRequest): Promise<RewardResult>;
  topTen(guildId: string): Promise<WalletBalance[]>;
}

export interface EconomyServices {
  guildId: string;
  wallets: WalletStore;
}
