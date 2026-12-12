const abbreviations = new Map([
  ["UTC", 0], ["GMT", 0],
  ["PST", -480], ["PDT", -420], ["MST", -420], ["MDT", -360],
  ["CST", -360], ["CDT", -300], ["EST", -300], ["EDT", -240],
  ["CET", 60], ["CEST", 120], ["JST", 540], ["AEST", 600], ["AEDT", 660],
]);
const commonOffsets = ["GMT+5:30", "GMT-8", "GMT-5", "GMT+1", "GMT+8", "GMT+10"];
const commonZones = ["Asia/Kolkata", "Europe/London", "America/New_York", "America/Los_Angeles"];
const zones = [...new Set([...commonZones, ...Intl.supportedValuesOf("timeZone").filter((zone) => zone !== "Asia/Calcutta")])];

function fixedOffset(zone: string) {
  const text = zone.toUpperCase().replace(/[\s]/g, "").replaceAll("−", "-");
  const abbreviation = abbreviations.get(text);
  if (abbreviation !== undefined) return abbreviation;
  const match = /^(?:GMT|UTC)([+-])(\d{1,2})(?::([0-5]\d))?$/.exec(text);
  if (!match) return undefined;
  const minutes = Number(match[2]) * 60 + Number(match[3] ?? 0);
  return minutes <= 14 * 60 ? (match[1] === "-" ? -minutes : minutes) : undefined;
}

function formatOffset(minutes: number) {
  const absolute = Math.abs(minutes);
  const hours = Math.floor(absolute / 60);
  const remainder = absolute % 60;
  return `GMT${minutes < 0 ? "-" : "+"}${hours}${remainder ? `:${String(remainder).padStart(2, "0")}` : ""}`;
}

export function suggestTimeZones(input: string) {
  const query = input.trim().toUpperCase().replaceAll("−", "-");
  const offsetQuery = query.replace(/\s/g, "").replace(/^UTC(?=[+-])/, "GMT").replace(/^GMT([+-])0(?=\d)/, "GMT$1");
  if (/^GMT[+-]/.test(offsetQuery)) {
    const exact = fixedOffset(offsetQuery);
    const choices = exact === undefined ? [] : [formatOffset(exact)];
    const sign = offsetQuery.startsWith("GMT-") ? -1 : 1;
    for (let minutes = 0; minutes <= 14 * 60; minutes += 15) {
      const value = minutes === 0 ? `GMT${sign < 0 ? "-" : "+"}0` : formatOffset(sign * minutes);
      if (value.startsWith(offsetQuery)) choices.push(value);
    }
    return [...new Set(choices)].slice(0, 25).map((value) => ({ name: value, value }));
  }

  const fixed = [...abbreviations].map(([value, minutes]) => ({
    value, name: minutes ? `${value} (${formatOffset(minutes)})` : value,
  }));
  return [
    ...fixed.slice(0, 4),
    ...commonOffsets.map((value) => ({ name: value, value })),
    ...fixed.slice(4),
    ...zones.map((value) => ({ name: value.replaceAll("_", " "), value })),
  ].filter(({ name }) => name.toUpperCase().includes(query.replaceAll("_", " "))).slice(0, 25);
}

export function parseMovieNightTime(date: string, time: string, zone: string) {
  const parts = /^(\d{2})-(\d{2})-(\d{4})$/.exec(date);
  if (!parts || !/^\d{2}:\d{2}$/.test(time)) return undefined;
  const [, day, month, year] = parts;
  const input = `${year}-${month}-${day}T${time}:00`;
  const wallTime = Date.parse(`${input}Z`);
  if (!Number.isFinite(wallTime) || new Date(wallTime).toISOString().slice(0, 19) !== input) return undefined;
  const offset = fixedOffset(zone);
  if (offset !== undefined) return new Date(wallTime - offset * 60_000);
  if (!/^[a-zA-Z_]+(?:\/[a-zA-Z0-9_+-]+)+$/.test(zone)) return undefined;

  try {
    const formatter = new Intl.DateTimeFormat("sv-SE", {
      timeZone: zone, calendar: "iso8601", numberingSystem: "latn", hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
    const asWallTime = (instant: number) => formatter.format(instant).replace(" ", "T");
    // Test the offsets on both sides of the date so skipped and repeated DST times are detected.
    const candidates = new Set<number>();
    for (const delta of [-36, 0, 36]) {
      const sample = wallTime + delta * 3_600_000;
      const offset = Date.parse(`${asWallTime(sample)}Z`) - sample;
      const instant = wallTime - offset;
      if (Number.isFinite(instant) && asWallTime(instant) === input) candidates.add(instant);
    }
    return candidates.size === 1 ? new Date([...candidates][0]!) : undefined;
  } catch (error) {
    if (error instanceof RangeError) return undefined;
    throw error;
  }
}
