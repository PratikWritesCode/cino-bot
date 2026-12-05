import type { MediaType } from "./title-search.js";

interface Genre {
  id: number;
  name: string;
  terms: string;
}

const sharedGenres: Genre[] = [
  { id: 16, name: "Animation", terms: "animation|animated|anime" },
  { id: 35, name: "Comedy", terms: "comedy|comedies|funny|rom[ -]?coms?" },
  { id: 80, name: "Crime", terms: "crime" },
  { id: 99, name: "Documentary", terms: "documentar(?:y|ies)" },
  { id: 18, name: "Drama", terms: "dramas?" },
  { id: 10751, name: "Family", terms: "family(?: friendly)?" },
  { id: 9648, name: "Mystery", terms: "myster(?:y|ies)" },
  { id: 37, name: "Western", terms: "westerns?" },
];

const scienceFiction = "sci(?:ence)?[ -]?fi(?:ction)?";

export const recommendationGenres: Record<MediaType, Genre[]> = {
  movie: [
    ...sharedGenres,
    { id: 28, name: "Action", terms: "action" },
    { id: 12, name: "Adventure", terms: "adventures?" },
    { id: 14, name: "Fantasy", terms: "fantasy" },
    { id: 36, name: "History", terms: "histor(?:y|ical)" },
    { id: 27, name: "Horror", terms: "horror|scary" },
    { id: 10402, name: "Music", terms: "music|musicals?" },
    { id: 10749, name: "Romance", terms: "romance|romantic|rom[ -]?coms?" },
    { id: 878, name: "Science Fiction", terms: scienceFiction },
    { id: 10770, name: "TV Movie", terms: "tv movies?" },
    { id: 53, name: "Thriller", terms: "thrillers?" },
    { id: 10752, name: "War", terms: "war" },
  ],
  tv: [
    ...sharedGenres,
    { id: 10759, name: "Action & Adventure", terms: "action|adventures?" },
    { id: 10762, name: "Kids", terms: "kids|children" },
    { id: 10763, name: "News", terms: "news" },
    { id: 10764, name: "Reality", terms: "reality" },
    { id: 10765, name: "Sci-Fi & Fantasy", terms: `${scienceFiction}|fantasy` },
    { id: 10766, name: "Soap", terms: "soaps?" },
    { id: 10767, name: "Talk", terms: "talk shows?" },
    { id: 10768, name: "War & Politics", terms: "war|politic(?:s|al)" },
  ],
};

const languages = {
  English: "en", Hindi: "hi", Tamil: "ta", Telugu: "te", Malayalam: "ml", Kannada: "kn", Bengali: "bn",
  Korean: "ko", Japanese: "ja", Spanish: "es", French: "fr", German: "de", Italian: "it", Chinese: "zh",
  Portuguese: "pt", Arabic: "ar", Turkish: "tr",
};

export interface RecommendationFilters {
  genres: number[];
  excludedGenres: number[];
  language?: string;
  maxMinutes?: number;
}

export function genreMatches(genre: Genre, query: string): boolean {
  return genre.name.toLowerCase() === query || new RegExp(`^(?:${genre.terms})$`).test(query);
}

function isExcludedTerm(text: string, index: number): boolean {
  const preceding = text.slice(0, index);
  return /\b(?:no|not|avoid|without|except|excluding)\s+(?:(?!\b(?:but|with|and)\b)[\w-]+\s+){0,2}$/.test(preceding);
}

export function parseRecommendationFilters(mediaType: MediaType, genreValue: string, taste: string) {
  const availableGenres = recommendationGenres[mediaType];
  const explicitGenre = availableGenres.find((genre) => genreMatches(genre, genreValue));
  if (genreValue && !explicitGenre) {
    return { error: `Choose a genre from the ${mediaType === "tv" ? "TV" : "movie"} genre suggestions.` };
  }

  const text = taste.toLowerCase().replace(/[‐‑–—]/g, "-");
  const included = new Set<Genre>();
  const excluded = new Set<Genre>();
  for (const genre of availableGenres) {
    const pattern = new RegExp(`\\b(${genre.terms})\\b`, "g");
    for (const match of text.matchAll(pattern)) {
      (isExcludedTerm(text, match.index) ? excluded : included).add(genre);
    }
  }
  if (explicitGenre) included.add(explicitGenre);
  if ([...included].some((genre) => excluded.has(genre))) {
    return { error: "The same genre was requested and excluded. Change the genre or taste and try again." };
  }

  const requestedLanguages = [];
  for (const [name, code] of Object.entries(languages)) {
    const match = new RegExp(`\\b${name.toLowerCase()}\\b`).exec(text);
    if (!match) continue;
    if (isExcludedTerm(text, match.index)) {
      return { error: "Name the original language you'd like, such as `Korean`." };
    }
    requestedLanguages.push({ name, code });
  }
  if (requestedLanguages.length > 1) return { error: "Choose one original language in your taste description." };
  const [language] = requestedLanguages;
  const duration = /\b(under|less than|up to|at most|max(?:imum)?)\s+(\d+(?:\.\d+)?|one|two|three)\s*[- ]?\s*(hours?|hrs?|h|minutes?|mins?|m)\b/.exec(text);
  let maxMinutes: number | undefined;
  if (duration?.[2] && duration[3]) {
    const [, comparison, amount, unit] = duration;
    const number = ({ one: 1, two: 2, three: 3 } as Record<string, number>)[amount] ?? Number(amount);
    const minutes = number * (unit.startsWith("h") ? 60 : 1);
    maxMinutes = comparison === "under" || comparison === "less than" ? Math.ceil(minutes) - 1 : Math.floor(minutes);
    if (maxMinutes < 1 || !Number.isSafeInteger(maxMinutes)) {
      return { error: "Enter a valid runtime limit, such as `under 90 minutes`." };
    }
  }

  const filters: RecommendationFilters = {
    genres: [...included].map(({ id }) => id),
    excludedGenres: [...excluded].map(({ id }) => id),
    language: language?.code,
    maxMinutes,
  };
  const matched = [
    ...[...included].map(({ name }) => name),
    ...[...excluded].map(({ name }) => `no ${name.toLowerCase()}`),
    language?.name,
    maxMinutes === undefined ? undefined : `up to ${maxMinutes} min${mediaType === "tv" ? " per episode" : ""}`,
  ].filter(Boolean);

  if (text && !included.size && !excluded.size && !language && maxMinutes === undefined) {
    return { error: "I couldn't find a matching filter in that description. Try a genre, a language, or a runtime limit, such as `Korean mystery under two hours`." };
  }
  return { filters, matched };
}
