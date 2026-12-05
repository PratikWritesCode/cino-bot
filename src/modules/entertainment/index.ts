import { movieCommand } from "./commands/movie.js";
import { recommendCommand } from "./commands/recommend.js";
import { trendingCommand } from "./commands/trending.js";
import { tvCommand } from "./commands/tv.js";

export type { EntertainmentServices, TitleSearch } from "./services/title-search.js";
export const entertainmentCommands = [movieCommand, tvCommand, trendingCommand, recommendCommand];
