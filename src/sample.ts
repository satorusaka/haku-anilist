// Made-up titles and people for the previews.
import { columns, most } from './capabilities.ts'

export const at = '2026-12-26T19:48:00', zone = 'Asia/Singapore'
const time = (day: number, clock: string) => new Date(`2026-12-${day}T${clock}:00+08:00`).toISOString()
const kestrel = 'Kestrel', harbour = 'Harbour Lights', tide = 'Low Tide', moss = 'Moss', foxes = 'Paper Foxes', orbit = 'The Long Orbit', ferry = 'Night Ferry', cedar = 'Salt & Cedar'
const rows = (items: object[]) => Array.from({ length: Math.ceil(items.length / columns.length) }, (_, row) => ({ id: String(row), ...Object.fromEntries(columns.map((key, column) => [key, items[row * columns.length + column] ?? null])) }))

export const next = { count: 3, title: orbit, note: 'Ep 12 · Final', short: 'Ep 12', at: time(26, '22:00'), still: null }

export const schedule = {
  count: 7, today: 3,
  items: ([[kestrel, 'Episode 11', 26, '18:30'], [orbit, 'Episode 12 · final', 26, '22:00'], [foxes, 'Episode 8', 26, '23:30'], [ferry, 'Episode 5', 27, '17:00'], [moss, 'Episode 24', 27, '21:30'], [harbour, 'Episode 3', 28, '20:00'], [tide, 'Episode 11', 30, '19:00']] as const)
    .map(([title, note, day, clock], index) => ({ id: String(index), title, note, at: time(day, clock), poster: null, later: day > 26 })),
}

export const progress = {
  count: 5, behind: 13,
  items: ([[kestrel, 'Ep 10 next · 2 behind', 10, 75, true], [foxes, 'Ep 7 next · 1 behind', 7, 50, true], [moss, 'Last ep next · 23 of 24', 24, 96, true], [cedar, 'Ep 5 next · 4 of 13', 5, 31, true], [harbour, 'Ep 3 airs Monday', 3, 17, false]] as const)
    .map(([title, note, episode, percent, ready], index) => ({ id: String(index), title, note, next: `Ep ${episode}`, mark: `${index}:${episode}`, ready, percent, poster: null })),
}

const tonight = { title: moss, detail: 'TV · 13 episodes · Slice of Life' }
export const pick = {
  count: 14, ...tonight, still: null, items: [{
    id: '1', ...tonight, score: '84%', ready: true, poster: null,
    about: 'A botanist moves into a greenhouse nobody has opened in forty years, and finds that something in it has been keeping careful notes on the neighbours.',
  }],
}

const cover = ([title, line]: readonly [string, string], index: number) => ({ id: String(index), title, line, poster: null })
const shelved = ([[ferry, '87%'], [kestrel, '84%'], [orbit, '91%'], [moss, '78%'], [foxes, '82%'], [cedar, '84%'], [tide, '76%'], [harbour, '80%']] as const).map(cover)
export const shelf = { label: 'Trending now', count: 8, title: ferry, detail: 'Trending now', still: null, items: shelved.slice(0, 4), rows: rows([...shelved, ...shelved.slice(2, 6)]) }

export const soon = {
  count: 6, items: ([[foxes, 'Sequel · 6 January', 11, 'days'], [tide, 'Movie · 23 January', 28, 'days'], [kestrel, 'Sequel · 4 April', 99, 'days'], [harbour, 'TV · July', 7, 'months'], [ferry, 'Movie · September', 9, 'months'], [moss, 'Sequel', 2028, '']] as const)
    .map(([title, detail, amount, unit]) => ({ title, detail, amount: String(amount), unit, poster: null })),
}

export const stats = {
  days: 48.2, titles: 213, episodes: 3127, score: 7.6, chapters: 5840, volumes: 412, series: 61,
  genres: ([['Slice of Life', 92], ['Drama', 81], ['Mystery', 47], ['Sci-Fi', 38]] as const).map(([name, count]) => ({ name, count, share: Math.round(count / 92 * 100) })),
}

const chance = (index: number) => { const value = Math.sin(index * 12.9898) * 43758.5453; return value - Math.floor(value) }
/** Up to a Saturday, with a streak of 12 days. */
export const activity = {
  streak: 12, week: 18, weeks: Array.from({ length: most.weeks }, (_, week) => Object.fromEntries(Array.from({ length: most.days }, (_, day) => {
    const index = week * 7 + day, luck = chance(index), busy = week > 15 ? 0.85 : week > 6 && week < 11 ? 0.55 : 0.3
    return [`d${day}`, index > 138 ? -1 : index > 126 ? 1 + Math.floor(luck * 4) : index === 126 || luck > busy ? 0 : 1 + Math.floor(luck / busy * 4)]
  }))),
}

export const friends = {
  count: 6, person: 'Robin', title: orbit, did: 'watched ep 11', face: null, still: null,
  items: ([['Robin', 'watched ep 11', orbit, '19:36'], ['Sam', 'finished', moss, '18:20'], ['Kit', 'plans to watch', ferry, '15:05'], ['Alex', 'read ch 42', foxes, '12:10'], ['Robin', 'finished', kestrel, '10:32'], ['Sam', 'watched ep 3', harbour, '09:15']] as const)
    .map(([person, did, title, clock], index) => ({ id: String(index), person, did, title, at: time(26, clock), face: null, poster: null })),
}

export const updates = {
  unread: 3, count: 6,
  items: ([[kestrel, 'Episode 11 aired', 'aired', 26, '18:30'], [foxes, 'New on AniList', 'added', 26, '11:00'], ['Sam', 'Liked your activity', 'like', 25, '21:00'], [moss, 'Episode 23 aired', 'aired', 20, '21:30'], ['Kit', 'Followed you', 'follow', 19, '14:00'], [ferry, 'Episode 4 aired', 'aired', 19, '17:00']] as const)
    .map(([title, note, kind, day, clock], index) => ({ id: String(index), title, note, kind, at: time(day, clock), poster: null })),
}

export const birthdays = {
  count: 6, name: 'Ilse Varga', from: harbour, face: null,
  items: ([['Ilse Varga', harbour], ['Tomo Reyes', kestrel], ['Marrow', moss], ['Wren Oduya', ferry], ['Odile Kestner', orbit], ['Pike', tide]] as const).map(([name, from], index) => ({ id: String(index), name, short: name.split(' ')[0]!, from, face: null })),
}

const listed = ([[orbit, 'TV · Sci-Fi · Airing', '0/12', '91%'], [ferry, 'TV · Mystery · Airing', '0/24', '87%'], [cedar, 'Movie · Drama', 'Movie', '84%'], [foxes, 'TV · Adventure', '0/13', '82%'], [harbour, 'ONA · Drama', '0/12', '80%'], [moss, 'TV · Slice of Life', '0/13', '78%'], [tide, 'OVA · Romance', '0/2', '76%'], [kestrel, 'TV · Action', '0/24', '74%']] as const)
  .map(([title, detail, progress, score], index) => ({ id: String(index), title, detail, progress, score, poster: null }))
export const titles = { count: 8, label: 'Planning', items: listed, rows: rows([...listed, ...listed.slice(2, 6)].map(({ id, title, progress }) => ({ id, title, line: progress, poster: null }))) }
