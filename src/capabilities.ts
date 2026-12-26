import { defineCapability } from 'haku-sdk/extension'

const number = { type: 'number' } as const, flag = { type: 'boolean' } as const
const words = (maxLength = 80) => ({ type: 'string', maxLength }) as const
const time = { type: 'string', maxLength: 32 } as const
const picture = { type: 'string', maxLength: 160, format: 'picture', nullable: true } as const
const object = <P extends Record<string, unknown>>(properties: P, more: object = {}) => ({ type: 'object' as const, required: Object.keys(properties), properties, ...more })
const list = <I>(maxItems: number, items: I) => ({ type: 'array' as const, maxItems, items })
const id = words(24)
const define = (name: string, report: Record<string, unknown>, actions: Record<string, unknown> = {}) =>
  defineCapability({ name: `satorusaka.anilist.${name}.v1`, report: object(report), actions } as Parameters<typeof defineCapability>[0])

/** The most of each list. Weeks and days are the activity grid's. */
export const most = { schedule: 60, progress: 40, shelf: 24, soon: 20, list: 36, covers: 24, friends: 20, updates: 20, birthdays: 12, genres: 4, weeks: 20, days: 7 }

/** A list can't fit its rows to the tile and have columns at once, so covers come in rows of four. The last row may be short. */
export const columns = ['a', 'b', 'c', 'd'] as const
const rows = (cover: Record<string, unknown>) => list(most.covers / columns.length, object({ id: words(4), ...Object.fromEntries(columns.map(key => [key, object(cover, { nullable: true })])) }))

export const next = define('next', { count: number, title: words(), note: words(), short: words(16), at: time, still: picture })

export const schedule = define('schedule', {
  count: number, today: number,
  /** `later` is any day after today. */
  items: list(most.schedule, object({ id, title: words(), note: words(32), at: time, poster: picture, later: flag })),
})

export const progress = define('progress', {
  count: number, behind: number,
  /** `ready` has something to watch or read. `mark` is what the button sends: the title and the episode, so a tap can't count twice. */
  items: list(most.progress, object({ id, title: words(), note: words(48), next: words(8), mark: words(24), ready: flag, percent: number, poster: picture })),
}, { watched: { args: object({ mark: words(24) }) } })

export const pick = define('pick', {
  count: number, title: words(), detail: words(), still: picture,
  /** The one title, as a list, because only a button on a list's row can name what it was drawn for. */
  items: list(1, object({ id, title: words(), detail: words(), about: words(320), score: words(8), ready: flag, poster: picture })),
}, { start: { args: object({ id }) }, again: { args: object({}) } })

const cover = { id, title: words(), poster: picture, line: words(24) }
export const shelf = define('shelf', { label: words(24), count: number, title: words(), detail: words(), still: picture, items: list(columns.length, object(cover)), rows: rows(cover) })

/** `amount` is a number of `unit`, or the year alone when AniList knows no more. */
export const soon = define('soon', { count: number, items: list(most.soon, object({ title: words(), detail: words(48), amount: words(8), unit: words(8), poster: picture })) })

export const stats = define('stats', {
  days: number, titles: number, episodes: number, score: number, chapters: number, volumes: number, series: number,
  genres: list(most.genres, object({ name: words(24), count: number, share: number })),
})

/** `d0` is a week's Monday: 0 for nothing, 1 to 4 for how much, and -1 for a day still to come. */
export const activity = define('activity', {
  streak: number, week: number,
  weeks: list(most.weeks, object(Object.fromEntries(Array.from({ length: most.days }, (_, day) => [`d${day}`, { type: 'integer', minimum: -1, maximum: 4 }])))),
})

export const friends = define('friends', {
  count: number, person: words(32), title: words(), did: words(48), face: picture, still: picture,
  items: list(most.friends, object({ id, person: words(32), did: words(48), title: words(), at: time, face: picture, poster: picture })),
})

export const updates = define('updates', {
  unread: number, count: number,
  items: list(most.updates, object({ id, title: words(), note: words(64), kind: { type: 'string', maxLength: 8, enum: ['aired', 'added', 'like', 'follow', 'reply'] }, at: time, poster: picture })),
})

export const birthdays = define('birthdays', { count: number, name: words(), from: words(), face: picture, items: list(most.birthdays, object({ id, name: words(), short: words(32), from: words(), face: picture })) })

export const titles = define('titles', {
  count: number, label: words(64),
  items: list(most.list, object({ id, title: words(), detail: words(64), progress: words(16), score: words(8), poster: picture })),
  rows: rows(cover),
})
