export const maxWorkLevel = 30;

export const studioJobs = [
  { id: "production-assistant", name: "Production Assistant", level: 1, pay: 250 },
  { id: "camera-assistant", name: "Camera Assistant", level: 2, pay: 400 },
  { id: "camera-operator", name: "Camera Operator", level: 4, pay: 650 },
  { id: "film-editor", name: "Film Editor", level: 7, pay: 1_000 },
  { id: "cinematographer", name: "Cinematographer", level: 10, pay: 1_500 },
  { id: "director", name: "Director", level: 15, pay: 2_250 },
  { id: "producer", name: "Producer", level: 19, pay: 3_000 },
  { id: "executive-producer", name: "Executive Producer", level: 23, pay: 4_000 },
  { id: "studio-executive", name: "Studio Executive", level: 27, pay: 5_250 },
  { id: "studio-head", name: "Studio Head", level: maxWorkLevel, pay: 7_000 },
] as const;

export type StudioJob = (typeof studioJobs)[number];
export type StudioJobId = StudioJob["id"];

export const starterJob = studioJobs[0];
export const shiftXp = 10;
export const xpPerLevel = 30;

export function workLevel(workXp: number): number {
  return Math.min(maxWorkLevel, 1 + Math.floor(workXp / xpPerLevel));
}

export function xpForLevel(level: number): number {
  return (level - 1) * xpPerLevel;
}

export function findStudioJob(id: string | undefined): StudioJob | undefined {
  return studioJobs.find((job) => job.id === id);
}
