export type GenreKey =
  | 'all'
  | 'thriller'
  | 'romance'
  | 'mystery'
  | 'social'
  | 'period'
  | 'action';

export type VisualAtmosphere =
  | 'rain'
  | 'golden'
  | 'noir'
  | 'glass'
  | 'twilight'
  | 'mist';

export interface SubtitleLine {
  startSec: number;
  endSec: number;
  speaker: string;
  text: string;
}

export interface Episode {
  id: string;
  seriesId?: string;
  number: number;
  title: string;
  synopsis: string;
  durationSec: number;
  atmosphere: VisualAtmosphere;
  tintHex: string;
  videoUrl?: string;
  isLocked?: boolean;
  subtitles: SubtitleLine[];
}

export interface DramaSeries {
  id: string;
  title: string;
  genreKey: Exclude<GenreKey, 'all'>;
  genreLabel: string;
  year: string;
  viewsLabel: string;
  rating: string;
  director: string;
  cast: string[];
  synopsis: string;
  posterUrl: string;
  accentHex: string;
  trendingRank?: number;
  episodeCount?: number;
  likesCount?: number;
  createdBy?: string;
  episodes: Episode[];
}

export interface WatchProgressItem {
  seriesId: string;
  seriesTitle: string;
  posterUrl: string;
  episodeNumber: number;
  episodeTitle: string;
  currentSec: number;
  watchedEpisodes: number[];
  updatedAt: number;
}

export interface WatchProgressMap {
  [seriesId: string]: WatchProgressItem;
}

export interface FavoriteItem {
  seriesId: string;
  seriesTitle: string;
  posterUrl: string;
  addedAt: number;
}

export interface UserProfileData {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  role: 'user';
}
