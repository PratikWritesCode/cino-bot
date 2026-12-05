import type { StudioJob, StudioJobId } from "./studio-job.js";

export const rewards = {
  daily: { amount: 1_000, cooldownMs: 24 * 60 * 60 * 1000 },
  shift: { cooldownMs: 60 * 60 * 1000, basePayPercent: 60, roundSeconds: 45 },
} as const;

export type RewardKind = keyof typeof rewards;

export interface WalletClaim {
  interactionId: string;
  amount: number;
  nextAt: Date;
  jobId?: StudioJobId;
  xpEarned?: number;
  fullAmount?: number;
  shiftNumber?: number;
}

export interface WalletDocument {
  // One wallet per Discord server and user. The key is "guildId:userId".
  _id: string;
  guildId: string;
  userId: string;
  balance: number;
  workXp?: number;
  jobId?: StudioJobId;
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
  workXp: number;
  xpEarned: number;
  job?: StudioJob;
  shiftNumber?: number;
}

export type WalletBalance = Pick<WalletDocument, "userId" | "balance">;

export interface WalletWorkXp {
  userId: string;
  workXp: number;
}

export interface WalletProfile {
  balance: number;
  workXp: number;
  job: StudioJob;
}

export interface WalletStore {
  profile(guildId: string, userId: string): Promise<WalletProfile>;
  selectJob(guildId: string, userId: string, job: StudioJob): Promise<boolean>;
  claim(request: RewardRequest): Promise<RewardResult>;
  completeShift(guildId: string, userId: string, interactionId: string, won: boolean): Promise<Pick<RewardResult, "amount" | "balance">>;
  topTen(guildId: string): Promise<WalletBalance[]>;
  topTenByXp(guildId: string): Promise<WalletWorkXp[]>;
}

export interface EconomyServices {
  guildId: string;
  wallets: WalletStore;
}
