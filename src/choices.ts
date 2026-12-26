// What the Owner chooses from in a widget's settings. The module filters by the same values.
export const listStatuses = [
  { value: 'current', label: 'Watching' }, { value: 'repeating', label: 'Rewatching' }, { value: 'planning', label: 'Planning' },
  { value: 'completed', label: 'Completed' }, { value: 'paused', label: 'Paused' }, { value: 'dropped', label: 'Dropped' },
] as const
export const formats = [
  { value: 'tv', label: 'TV' }, { value: 'tv_short', label: 'TV short' }, { value: 'movie', label: 'Movie' }, { value: 'ova', label: 'OVA' }, { value: 'ona', label: 'ONA' },
  { value: 'special', label: 'Special' }, { value: 'music', label: 'Music' }, { value: 'manga', label: 'Manga' }, { value: 'novel', label: 'Light novel' }, { value: 'one_shot', label: 'One-shot' },
] as const
export const airingStates = [
  { value: 'releasing', label: 'Airing or ongoing' }, { value: 'finished', label: 'Finished' }, { value: 'not_yet_released', label: 'Not out yet' }, { value: 'hiatus', label: 'On hiatus' }, { value: 'cancelled', label: 'Cancelled' },
] as const
/** A widget setting holds 16 at most, so AniList's two smallest are left out: Ecchi and Mahou Shoujo. */
export const genres = ['Action', 'Adventure', 'Comedy', 'Drama', 'Fantasy', 'Horror', 'Mecha', 'Music', 'Mystery', 'Psychological', 'Romance', 'Sci-Fi', 'Slice of Life', 'Sports', 'Supernatural', 'Thriller']
export const types = [{ value: 'anime', label: 'Anime' }, { value: 'manga', label: 'Manga' }] as const
