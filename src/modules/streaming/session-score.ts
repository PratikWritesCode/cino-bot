import { streamReward } from "./config.js";

export const firstAwardMs = streamReward.minimumMinutes * 60_000;
const intervalMs = streamReward.intervalMinutes * 60_000;

export function cappedPoints(points: number, alreadyEarned: number) {
  return Math.min(points, Math.max(0, streamReward.dailyPointLimit - alreadyEarned));
}

export function scoreSession(start: number, stop: number, untilNext: number, dayKey: (date: Date) => string) {
  const days = [];
  let cursor = start;
  let midnightPoints = 0;
  while (cursor < stop || midnightPoints > 0) {
    const day = dayKey(new Date(cursor));
    let end = stop;
    const crossesMidnight = day !== dayKey(new Date(stop));
    if (crossesMidnight) {
      // Find local midnight, including in timezones with daylight-saving transitions.
      let low = cursor;
      while (end - low > 1) {
        const middle = low + Math.floor((end - low) / 2);
        if (dayKey(new Date(middle)) === day) low = middle;
        else end = middle;
      }
    }
    const duration = end - cursor;
    const beyondFirst = duration - untilNext;
    let points = midnightPoints;
    midnightPoints = 0;
    if (beyondFirst >= 0) {
      points += (1 + Math.floor(beyondFirst / intervalMs)) * streamReward.intervalPoints;
      untilNext = intervalMs - beyondFirst % intervalMs;
      if (crossesMidnight && untilNext === intervalMs) {
        midnightPoints = streamReward.intervalPoints;
        points -= midnightPoints;
      }
    } else {
      untilNext -= duration;
    }
    days.push({ day, start: cursor, duration, points, untilNext });
    cursor = end;
  }
  return days;
}
