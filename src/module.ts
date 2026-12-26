import { defineRuntimeModule } from 'haku-sdk/runtime'
import type { RuntimePhoto, RuntimeReport, RuntimeResource } from 'haku-sdk/runtime'
import * as anilist from './anilist.ts'
import type { Airing, Context, Entry, FuzzyDate, Kind, Media, Person, Settings, Shelf, Status } from './anilist.ts'
import * as capabilities from './capabilities.ts'
import { columns, most } from './capabilities.ts'
import { airingStates, formats, listStatuses } from './choices.ts'

type Given = Record<string, string | number | boolean | null | string[]>

const second = 1_000, minute = 60 * second, day = 24 * 60 * minute
const iso = (seconds: number) => new Date(seconds * second).toISOString()
const short = (text: string, most: number) => text.length > most ? `${text.slice(0, most - 1).trimEnd()}…` : text
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`

/** Days since 1970, for a date such as 2026-12-27. */
const dayNumber = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / day)
const today = (ctx: Context) => dayNumber(ctx.time.date(ctx.now()))
const fuzzy = (ctx: Context): FuzzyDate => { const [year, month, day] = ctx.time.date(ctx.now()).split('-').map(Number) as [number, number, number]; return { year, month, day } }
/** Orders dates that may miss a day or a month. */
const dated = ({ year, month, day }: FuzzyDate) => (year ?? 0) * 10_000 + (month ?? 0) * 100 + (day ?? 0)

const formatNames = Object.fromEntries(formats.map(({ value, label }) => [value.toUpperCase(), label])) as Record<string, string>
const formatOf = (media: Media) => media.format ? formatNames[media.format] ?? 'Other' : media.type === 'ANIME' ? 'Anime' : 'Manga'
/** An address longer than a report takes is no picture. AniList's have about 100 characters. */
const picture = (url: string | null) => url && url.length <= 160 ? url : null
const pictures = (media: Media) => ({ poster: picture(media.coverImage.large), still: picture(media.bannerImage) ?? picture(media.coverImage.large) })
const dots = (...parts: (string | false | 0 | null | undefined)[]) => parts.filter(Boolean).join(' · ')

/** What someone tapped that AniList refused, by title, for as long as it says so. */
const problems = new Map<number, number>()
/** Whether this copy of the module has read anything yet. */
let started = false
/** How often someone asked for another title today. */
let turn = 0

const watching = (entries: Entry[]) => entries.filter(({ status }) => status === 'CURRENT' || status === 'REPEATING')

/** How many episodes or chapters are out, or null when AniList doesn't know, as for a manga that still runs. */
function out({ type, status, episodes, chapters, nextAiringEpisode }: Media) {
  if (status === 'NOT_YET_RELEASED') return 0
  if (type === 'MANGA') return status === 'FINISHED' ? chapters : null
  return nextAiringEpisode ? nextAiringEpisode.episode - 1 : status === 'FINISHED' ? episodes : null
}
const all = (media: Media) => media.type === 'ANIME' ? media.episodes : media.chapters

function when(ctx: Context, seconds: number) {
  const date = ctx.time.date(seconds * second), ahead = dayNumber(date) - today(ctx)
  if (ahead <= 0) return 'today'
  if (ahead === 1) return 'tomorrow'
  return ahead < 7 ? weekdays[new Date(`${date}T00:00:00Z`).getUTCDay()]! : `${Number(date.slice(8))} ${months[Number(date.slice(5, 7)) - 1]!.slice(0, 3)}`
}

async function weekOf(ctx: Context, key: string) {
  if (key === 'popular') return anilist.week(ctx, key, await anilist.popular(ctx))
  const shows = watching(await anilist.current(ctx, 'ANIME')).map(({ media }) => media).filter(({ status }) => status !== 'FINISHED')
  return anilist.week(ctx, key, shows.map(({ id }) => id))
}

/** An episode that aired stays for an hour, then the next one takes over. */
async function nextReport(ctx: Context, who: Person) {
  const shows = watching(await anilist.current(ctx, 'ANIME')).map(({ media }) => media)
  const known = new Map(shows.map(media => [media.id, media]))
  const episodes = new Map<string, { episode: number; airingAt: number; media: Media }>()
  for (const { episode, airingAt, media } of await weekOf(ctx, 'mine')) episodes.set(`${media.id}/${episode}`, { episode, airingAt, media: known.get(media.id) ?? media })
  for (const media of shows) if (media.nextAiringEpisode) episodes.set(`${media.id}/${media.nextAiringEpisode.episode}`, { ...media.nextAiringEpisode, media })
  const ahead = [...episodes.values()].filter(({ airingAt }) => (airingAt + 3600) * second > ctx.now()).sort((a, b) => a.airingAt - b.airingAt)
  const first = ahead[0]
  if (!first) return { count: 0, title: '', note: '', short: '', at: iso(ctx.now() / second), still: null }
  return {
    count: ahead.length, title: anilist.titleOf(first.media.title, who), note: dots(`Ep ${first.episode}`, first.episode === first.media.episodes && 'Final'),
    short: `Ep ${first.episode}`, at: iso(first.airingAt), still: pictures(first.media).still,
  }
}

function scheduleReport(ctx: Context, who: Person, week: Airing[]) {
  const now = today(ctx), dayOf = ({ airingAt }: Airing) => dayNumber(ctx.time.date(airingAt * second)) - now
  const items = week.filter(one => dayOf(one) >= 0 && dayOf(one) < 7)
  return {
    count: items.length, today: items.filter(one => dayOf(one) === 0).length,
    items: items.slice(0, most.schedule).map(one => ({
      id: String(one.id), title: anilist.titleOf(one.media.title, who), note: dots(`Episode ${one.episode}`, one.episode === one.media.episodes && 'final'),
      at: iso(one.airingAt), poster: pictures(one.media).poster, later: dayOf(one) > 0,
    })),
  }
}

/** Where someone is in a title: what comes next, and how much of it is out. */
function placeOf(ctx: Context, { media, progress }: Entry) {
  const [unit, last] = media.type === 'ANIME' ? ['Ep', 'Last ep'] : ['Ch', 'Last ch']
  const total = all(media), released = out(media), next = progress + 1
  const ready = released === null ? media.status !== 'NOT_YET_RELEASED' && !(total && progress >= total) : progress < released
  const behind = released === null || !ready ? 0 : released - progress
  const airs = media.nextAiringEpisode
  const note = ready
    ? dots(`${next === total ? last : `${unit} ${next}`} next`, media.status === 'FINISHED' && total ? `${progress} of ${total}` : behind > 0 && `${behind} behind`)
    : airs ? `Ep ${airs.episode} airs ${when(ctx, airs.airingAt)}` : media.status === 'NOT_YET_RELEASED' ? 'Not out yet' : 'Caught up'
  return { next, ready, behind, note, airsAt: airs?.airingAt ?? Infinity, left: total ? total - progress : Infinity, percent: Math.min(100, Math.round(progress / (total || released || Infinity) * 100)), label: `${unit} ${next}` }
}

async function progressReport(ctx: Context, who: Person, given: Given = {}) {
  const type: Kind = given.type === 'manga' ? 'MANGA' : 'ANIME', signedIn = anilist.signedIn(ctx)
  const rows = watching(await anilist.current(ctx, type)).map(entry => ({ entry, title: anilist.titleOf(entry.media.title, who), ...placeOf(ctx, entry) }))
  const usual = (a: typeof rows[number], b: typeof rows[number]) => Number(b.ready) - Number(a.ready)
    || (a.ready ? b.entry.updatedAt - a.entry.updatedAt : a.airsAt === b.airsAt ? b.entry.updatedAt - a.entry.updatedAt : a.airsAt - b.airsAt)
  const sorts: Record<string, typeof usual> = {
    behind: (a, b) => b.behind - a.behind || usual(a, b), left: (a, b) => Number(b.ready) - Number(a.ready) || (a.left === b.left ? usual(a, b) : a.left - b.left),
    title: (a, b) => a.title.toLowerCase() < b.title.toLowerCase() ? -1 : 1,
  }
  const shown = rows.filter(({ ready }) => ready || !given.hide).sort(sorts[String(given.sort)] ?? usual)
  return {
    count: shown.length, behind: rows.reduce((sum, { behind }) => sum + behind, 0),
    items: shown.slice(0, most.progress).map(({ entry, title, next, ready, note, percent, label }) => ({
      id: String(entry.media.id), title, note: ctx.now() - (problems.get(entry.media.id) ?? -Infinity) < minute ? 'AniList didn’t save that' : note, next: label, mark: `${entry.media.id}:${next}`,
      ready: ready && signedIn, percent, poster: pictures(entry.media).poster,
    })),
  }
}

/** The same order all day, so what is picked stays until someone asks for another. */
const scatter = (id: number, seed: number) => Math.imul(id ^ seed * 0x9E3779B1, 0x85EBCA6B) >>> 0

async function pickReport(ctx: Context, who: Person, given: Given = {}) {
  const type: Kind = given.type === 'manga' ? 'MANGA' : 'ANIME', signedIn = anilist.signedIn(ctx), seed = today(ctx)
  const planned = (await anilist.current(ctx, type)).filter(({ status, media }) => status === 'PLANNING' && media.status !== 'NOT_YET_RELEASED' && (given.kind !== 'movie' || media.format === 'MOVIE') && (given.kind !== 'series' || media.format !== 'MOVIE'))
    .sort((a, b) => scatter(a.media.id, seed) - scatter(b.media.id, seed))
  const media = planned[turn % (planned.length || 1)]?.media
  if (!media) return { count: 0, title: '', detail: '', about: '', score: '', still: null, poster: null, items: [] }
  const total = all(media)
  const about = await anilist.about(ctx, media.id).catch(() => '')
  const title = anilist.titleOf(media.title, who), detail = dots(formatOf(media), total && total > 1 && plural(total, type === 'ANIME' ? 'episode' : 'chapter'), media.genres[0]), { still, poster } = pictures(media)
  return {
    count: planned.length, title, detail, about: short(about, 320), score: media.averageScore ? `${media.averageScore}%` : '', still, poster,
    items: [{ id: String(media.id), ready: signedIn }],
  }
}

type Cover = { id: string; title: string; poster: string | null; line: string }
/** Covers in rows of four. Places without a title are null. */
const inRows = (covers: Cover[]) => Array.from({ length: Math.ceil(Math.min(covers.length, most.covers) / columns.length) }, (_, row) => ({
  id: String(row), ...Object.fromEntries(columns.map((key, column) => [key, covers[row * columns.length + column] ?? null])),
}))

async function shelfReport(ctx: Context, who: Person, given: Given = {}) {
  const shelf = (String(given.shelf) in anilist.shelves ? given.shelf : 'trending') as Shelf
  const found = await anilist.onShelf(ctx, shelf)
  const covers = found.map((media): Cover => ({ id: String(media.id), title: anilist.titleOf(media.title, who), poster: pictures(media).poster, line: media.averageScore ? `${media.averageScore}%` : formatOf(media) }))
  const first = found[0]
  return { label: anilist.shelves[shelf], count: covers.length, title: covers[0]?.title ?? '', detail: anilist.shelves[shelf], still: first ? pictures(first).still : null, items: covers.slice(0, columns.length), rows: inRows(covers) }
}

/** How far a date is, in the largest unit that says it well. AniList often knows only the month or the year. */
function countdown(ctx: Context, { year, month, day }: FuzzyDate): { amount: string; unit: string; on: string; order: number } | undefined {
  if (!year) return
  const now = fuzzy(ctx), order = dated({ year, month: month ?? 13, day: day ?? 32 })
  const of = (amount: number, unit: string, on: string) => ({ amount: String(amount), unit: amount === 1 ? unit : `${unit}s`, on, order })
  if (month && day) {
    const days = dayNumber(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`) - today(ctx)
    return days < 0 ? undefined : of(days, 'day', `${day} ${months[month - 1]}`)
  }
  if (month) {
    const ahead = (year - now.year!) * 12 + month - now.month!
    return ahead < 0 ? undefined : of(ahead, 'month', months[month - 1]! + (ahead > 11 ? ` ${year}` : ''))
  }
  return year < now.year! ? undefined : { amount: String(year), unit: '', on: '', order }
}

async function soonReport(ctx: Context, who: Person) {
  const [anime, manga, seen] = [await anilist.current(ctx, 'ANIME'), await anilist.current(ctx, 'MANGA'), await anilist.finished(ctx, 'ANIME', 2)]
  const planned = [...anime, ...manga].filter(({ status, media }) => status === 'PLANNING' && media.status === 'NOT_YET_RELEASED').map(({ media }) => media)
  const listed = new Set([...anime, ...seen].map(({ media }) => media.id))
  const watched = [...watching(anime), ...seen.filter(({ status }) => status === 'COMPLETED')]
  const sequels = [...new Set(watched.flatMap(({ media }) => media.relations?.edges ?? []).filter(({ relationType, node }) => relationType === 'SEQUEL' && node.type === 'ANIME' && node.status === 'NOT_YET_RELEASED' && !listed.has(node.id)).map(({ node }) => node.id))].sort((a, b) => a - b).slice(0, 50)
  const items = [...planned.map(media => ({ media, sequel: false })), ...(await anilist.byId(ctx, sequels)).map(media => ({ media, sequel: true }))]
    .flatMap(({ media, sequel }) => { const left = countdown(ctx, media.startDate); return left ? [{ media, sequel, left }] : [] }).sort((a, b) => a.left.order - b.left.order)
  return {
    count: items.length,
    items: items.slice(0, most.soon).map(({ media, sequel, left }) => ({ title: anilist.titleOf(media.title, who), detail: dots(sequel ? 'Sequel' : formatOf(media), left.on), amount: left.amount, unit: left.unit, poster: pictures(media).poster })),
  }
}

async function statsReport(ctx: Context, { statistics: { anime, manga }, mediaListOptions }: Person) {
  const counts = new Map<string, number>()
  for (const { media, status } of [...await anilist.finished(ctx, 'ANIME', 2), ...watching(await anilist.current(ctx, 'ANIME'))]) if (status !== 'DROPPED') for (const genre of media.genres) counts.set(genre, (counts.get(genre) ?? 0) + 1)
  const genres = [...counts].sort((a, b) => b[1] - a[1]).slice(0, most.genres)
  const tenth = (value: number) => Math.round(value * 10) / 10
  return {
    days: tenth(anime.minutesWatched / 1440), titles: anime.count, episodes: anime.episodesWatched,
    score: mediaListOptions?.scoreFormat === 'POINT_100' ? tenth(anime.meanScore) : tenth(anime.meanScore / 10),
    chapters: manga.chaptersRead, volumes: manga.volumesRead, series: manga.count,
    genres: genres.map(([name, count]) => ({ name, count, share: Math.round(count / genres[0]![1] * 100) })),
  }
}

function activityReport(ctx: Context, { stats }: Person) {
  const amounts = new Map((stats?.activityHistory ?? []).map(({ date, amount }) => [Math.floor(date * second / day), amount]))
  const now = today(ctx)
  // 1 January 1970 was a Thursday, three days after a Monday.
  const monday = now - (now + 3) % 7, first = monday - (most.weeks - 1) * 7
  const seen = [...amounts].filter(([date]) => date >= first).map(([, amount]) => amount).sort((a, b) => a - b)
  // Quarters of the person's own busy days, so a quiet watcher gets four shades too.
  const level = (amount: number) => amount <= 0 ? 0 : 1 + [0.25, 0.5, 0.75].filter(part => amount > seen[Math.floor((seen.length - 1) * part)]!).length
  let streak = 0
  for (let date = amounts.get(now) ? now : now - 1; amounts.get(date); date--) streak++
  return {
    streak, week: Array.from({ length: now - monday + 1 }, (_, index) => amounts.get(monday + index) ?? 0).reduce((sum, amount) => sum + amount, 0),
    weeks: Array.from({ length: most.weeks }, (_, week) => Object.fromEntries(Array.from({ length: most.days }, (_, weekday) => { const date = first + week * 7 + weekday; return [`d${weekday}`, date > now ? -1 : level(amounts.get(date) ?? 0)] }))),
  }
}

/** AniList's own words, such as "watched episode" and "3 - 5". */
function deed(status: string, progress: string | null) {
  if (status === 'completed') return 'finished'
  const several = progress?.includes(' - ') ? 's' : ''
  return short(progress ? `${status.replace(/episode$/, `ep${several}`).replace(/chapter$/, `ch${several}`)} ${progress.replace(' - ', '–')}` : status, 48)
}

async function friendsReport(ctx: Context, who: Person) {
  const items = (await anilist.following(ctx)).map(({ id, status, progress, createdAt, user, media }) => ({
    id: String(id), person: user!.name.slice(0, 32), did: deed(status, progress), title: anilist.titleOf(media!.title, who), at: iso(createdAt), face: picture(user!.avatar.medium), ...pictures(media!),
  }))
  const first = items[0]
  return {
    count: items.length, person: first?.person ?? '', title: first?.title ?? '', did: first?.did ?? '', face: first?.face ?? null, still: first?.still ?? null,
    items: items.slice(0, most.friends).map(({ still, ...item }) => item),
  }
}

async function updatesReport(ctx: Context, who: Person) {
  const { unread, items } = await anilist.notifications(ctx)
  const words: Record<string, [kind: string, note: string]> = {
    FollowingNotification: ['follow', 'Followed you'], ActivityLikeNotification: ['like', 'Liked your activity'], ActivityReplyLikeNotification: ['like', 'Liked your reply'], ThreadLikeNotification: ['like', 'Liked your thread'], ThreadCommentLikeNotification: ['like', 'Liked your comment'],
    ActivityMentionNotification: ['reply', 'Mentioned you'], ThreadCommentMentionNotification: ['reply', 'Mentioned you'], ActivityMessageNotification: ['reply', 'Sent you a message'],
  }
  const read = items.slice(0, most.updates).map(({ __typename, id, createdAt, episode, media, user }) => {
    const [kind, note] = __typename === 'AiringNotification' ? ['aired', `Episode ${episode} aired`] : __typename === 'RelatedMediaAdditionNotification' ? ['added', 'New on AniList'] : words[__typename] ?? ['reply', 'Replied to you']
    return { id: String(id), title: media ? anilist.titleOf(media.title, who) : user?.name ?? 'AniList', note, kind, at: iso(createdAt), poster: media ? pictures(media).poster : null }
  })
  return { unread, count: read.length, items: read }
}

async function birthdaysReport(ctx: Context, who: Person) {
  const items = (await anilist.birthdays(ctx)).slice(0, most.birthdays).map(({ id, name, image, media }) => ({
    id: String(id), name: short(name.userPreferred, 80), short: short(name.first?.trim() || name.userPreferred, 32), from: anilist.titleOf(media.nodes[0]!.title, who), face: picture(image.large),
  }))
  return { count: items.length, name: items[0]?.name ?? '', from: items[0]?.from ?? '', face: items[0]?.face ?? null, items }
}

/** A person's score in the way they score on AniList, or everyone's while they gave none. */
function scoreOf({ score, media }: Entry, who: Person) {
  if (!score) return media.averageScore ? `${media.averageScore}%` : ''
  switch (who.mediaListOptions?.scoreFormat) {
    case 'POINT_5': return `${score}/5`
    case 'POINT_3': return ['', 'Bad', 'Okay', 'Good'][score] ?? ''
    default: return String(score)
  }
}

const chosen = (value: Given[string] | undefined) => Array.isArray(value) ? value : []
const states: Record<string, string> = { RELEASING: 'Airing', NOT_YET_RELEASED: 'Not out yet', HIATUS: 'On hiatus', CANCELLED: 'Cancelled' }

async function titlesReport(ctx: Context, who: Person, given: Given = {}) {
  const type: Kind = given.type === 'manga' ? 'MANGA' : 'ANIME'
  const names = String(given.custom ?? '').split(',').map(name => name.trim().toLowerCase()).filter(Boolean)
  const statuses = new Set(given.lists === undefined ? ['CURRENT'] : chosen(given.lists).map(value => value.toUpperCase()))
  // The long list is only read for who asks for it. A list of one's own can hold any title.
  const late = names.length > 0 || statuses.has('COMPLETED') || statuses.has('DROPPED')
  const entries = [...await anilist.current(ctx, type), ...late ? await anilist.finished(ctx, type) : []]
  const allowed = (picked: string[], options: readonly { value: string }[]) => picked.length && picked.length < options.length ? new Set(picked.map(value => value.toUpperCase())) : undefined
  const format = allowed(chosen(given.formats), formats), state = allowed(chosen(given.airing), airingStates)
  const genre = chosen(given.genres)
  const found = entries.filter(({ status, custom, media }) => (statuses.has(status) || custom.some(name => names.includes(name.toLowerCase())))
    && (!format || format.has(media.format ?? '')) && (!state || state.has(media.status)) && (!genre.length || media.genres.some(one => genre.includes(one))))
    .map(entry => ({ entry, title: anilist.titleOf(entry.media.title, who) }))
  type Row = typeof found[number]
  const highest = (of: (row: Row) => number) => (a: Row, b: Row) => of(b) - of(a)
  const sorts: Record<string, (a: Row, b: Row) => number> = {
    title: (a, b) => { const [x, y] = [a.title.toLowerCase(), b.title.toLowerCase()]; return x < y ? -1 : x > y ? 1 : 0 },
    updated: highest(({ entry }) => entry.updatedAt), added: highest(({ entry }) => entry.createdAt), started: highest(({ entry }) => dated(entry.startedAt)), finished: highest(({ entry }) => dated(entry.completedAt)),
    score: highest(({ entry }) => entry.score * 1000 + (entry.media.averageScore ?? 0)), progress: highest(({ entry }) => entry.progress), popularity: highest(({ entry }) => entry.media.popularity),
    airing: (a, b) => { const [x, y] = [a, b].map(({ entry }) => entry.media.nextAiringEpisode?.airingAt ?? 1e12) as [number, number]; return x - y },
  }
  found.sort(sorts[String(given.sort)] ?? sorts.updated!)
  if (given.reverse) found.reverse()

  const own = names.length ? entries.flatMap(({ custom }) => custom).find(name => names.includes(name.toLowerCase())) : undefined
  const label = statuses.size + names.length !== 1 ? 'My list' : own ?? (names.length ? String(given.custom).trim() : type === 'MANGA' && statuses.has('CURRENT') ? 'Reading' : type === 'MANGA' && statuses.has('REPEATING') ? 'Rereading'
    : listStatuses.find(({ value }) => statuses.has(value.toUpperCase()))?.label ?? 'My list')
  const items = found.slice(0, most.list).map(({ entry, title }) => {
    const { media, progress } = entry, total = all(media)
    return {
      id: String(media.id), title, detail: short(dots(formatOf(media), media.genres[0], media.type === 'MANGA' && media.status === 'RELEASING' ? 'Ongoing' : states[media.status]), 64),
      progress: total === 1 ? formatOf(media) : total && progress >= total ? plural(total, type === 'ANIME' ? 'ep' : 'ch') : `${progress}/${total ?? '?'}`, score: scoreOf(entry, who), poster: pictures(media).poster,
    }
  })
  return { count: found.length, label: short(label, 64), items, rows: inRows(items.map(({ id, title, poster, progress }) => ({ id, title, poster, line: progress }))) }
}

const eventOf = (who: Person) => ({ episode, airingAt, media }: Airing) => ({
  title: `${anilist.titleOf(media.title, who)} · Ep ${episode}`, start: iso(airingAt), end: iso(airingAt + (media.duration ?? 24) * 60), allDay: false,
})

const name = (key: keyof Omit<typeof capabilities, 'most' | 'columns'>) => capabilities[key].name
const sensors: { key: string; of: string; label: string; icon: string; unit?: string; digits?: number }[] = [
  { key: 'behind', of: 'me', label: 'Episodes behind', icon: 'playlist_play' }, { key: 'today', of: 'me', label: 'Episodes airing today', icon: 'live_tv' },
  { key: 'days', of: 'profile', label: 'Days watched', icon: 'schedule', unit: 'd', digits: 1 }, { key: 'episodes', of: 'profile', label: 'Episodes watched', icon: 'tv' },
  { key: 'unread', of: 'social', label: 'Unread updates', icon: 'notifications' },
]

const load = async (ctx: Context, key: string): Promise<RuntimeReport[]> => {
  const who = await anilist.person(ctx)
  const [of, sensor] = key.split('/') as [string, string?]
  const report = (capability: string, value: unknown): RuntimeReport => ({ key, capability, value })
  switch (sensor) {
    case undefined: break
    case 'behind': return [report('sensor.number.v1', { value: (await progressReport(ctx, who)).behind, digits: 0 })]
    case 'today': return [report('sensor.number.v1', { value: scheduleReport(ctx, who, await weekOf(ctx, 'mine')).today, digits: 0 })]
    case 'days': return [report('sensor.number.v1', { value: Math.round(who.statistics.anime.minutesWatched / 144) / 10, unit: 'd', digits: 1 })]
    case 'episodes': return [report('sensor.number.v1', { value: who.statistics.anime.episodesWatched, digits: 0 })]
    case 'unread': return [report('sensor.number.v1', { value: (await anilist.notifications(ctx)).unread, digits: 0 })]
  }
  const calendar = (week: Airing[]) => report('calendar.events.v1', { events: week.slice(0, 40).map(eventOf(who)) })
  switch (of) {
    case 'me': {
      const week = await weekOf(ctx, 'mine')
      return [report(name('next'), await nextReport(ctx, who)), report(name('schedule'), scheduleReport(ctx, who, week)), calendar(week),
        report(name('progress'), await progressReport(ctx, who)), report(name('pick'), await pickReport(ctx, who)), report(name('titles'), await titlesReport(ctx, who))]
    }
    case 'popular': { const week = await weekOf(ctx, 'popular'); return [report(name('schedule'), scheduleReport(ctx, who, week)), calendar(week)] }
    case 'soon': return [report(name('soon'), await soonReport(ctx, who))]
    case 'profile': return [report(name('stats'), await statsReport(ctx, who)), report(name('activity'), activityReport(ctx, who))]
    case 'discover': return [report(name('shelf'), await shelfReport(ctx, who))]
    case 'birthdays': return [report(name('birthdays'), await birthdaysReport(ctx, who))]
    case 'social': return [report(name('friends'), await friendsReport(ctx, who)), report(name('updates'), await updatesReport(ctx, who))]
    default: return []
  }
}

const albums = [{ kind: 'watching', label: 'Watching' }, { kind: 'planning', label: 'Planning' }, { kind: 'favourites', label: 'Favourites' }]
async function album(ctx: Context, kind: string): Promise<Media[]> {
  const found = kind === 'favourites' ? await anilist.onShelf(ctx, 'favourites')
    : (await anilist.current(ctx, 'ANIME')).filter(({ status }) => kind === 'planning' ? status === 'PLANNING' : status === 'CURRENT' || status === 'REPEATING').map(({ media }) => media)
  return found.filter(({ bannerImage }) => bannerImage)
}

export const { catalog, refresh, report, invoke, calendar, browse, resolve } = defineRuntimeModule<Settings>({
  async catalog(ctx) {
    // A busy AniList says nothing about the name or the token, so the connection starts, and fills in once AniList answers.
    const label = await anilist.person(ctx).then(({ name }) => name, error => { if (error instanceof anilist.Busy) return ctx.settings.username.trim().replace(/^@/, ''); throw error })
    const parts = (of: string): RuntimeResource[] => sensors.filter(sensor => sensor.of === of).map(({ key, label, icon }, order) => ({ key: `${of}/${key}`, label, icon, order, partOf: of, capabilities: ['sensor.number.v1'] }))
    return [
      { key: 'me', label, icon: 'person', order: 0, default: true, capabilities: [...(['next', 'schedule', 'progress', 'pick', 'titles'] as const).map(name), 'calendar.events.v1'] }, ...parts('me'),
      { key: 'soon', label, icon: 'upcoming', order: 1, capabilities: [name('soon')] },
      { key: 'profile', label, icon: 'bar_chart', order: 2, capabilities: [name('stats'), name('activity')] }, ...parts('profile'),
      ...anilist.signedIn(ctx) ? [{ key: 'social', label, icon: 'group', order: 3, capabilities: [name('friends'), name('updates')] }, ...parts('social')] : [],
      { key: 'popular', label: 'Popular shows', icon: 'trending_up', order: 4, capabilities: [name('schedule'), 'calendar.events.v1'] },
      { key: 'discover', label: 'AniList', icon: 'explore', order: 5, capabilities: [name('shelf')] },
      { key: 'birthdays', label: 'AniList', icon: 'cake', order: 6, capabilities: [name('birthdays')] },
    ]
  },

  async refresh(ctx, all) {
    // Haku starts the module to test a connection, and again to use it. Reading everything both times is more than
    // AniList takes in a minute, so the first time reads what most widgets show, and Haku asks for the rest soon after.
    const first = !started && all.length > 1 ? all.filter(key => key.split('/')[0] === 'me') : []
    started = true
    const keys = first.length ? first : all
    if (keys.length < all.length) await ctx.resources.reload()
    const found: RuntimeReport[] = []
    let failure: unknown
    // One after the other: AniList blocks a burst of requests. One that fails leaves the rest as they are.
    for (const key of keys) await load(ctx, key).then(reports => { found.push(...reports) }, error => {
      if (anilist.isRefusal(error)) throw error
      failure = error
      ctx.log('warn', `${key}: ${error instanceof Error ? error.message : 'no answer'}`)
    })
    if (failure && !found.length) throw failure
    return found
  },

  async report(ctx, { capability, settings }) {
    const who = await anilist.person(ctx)
    switch (capability) {
      case name('progress'): return progressReport(ctx, who, settings)
      case name('pick'): return pickReport(ctx, who, settings)
      case name('shelf'): return shelfReport(ctx, who, settings)
      case name('titles'): return titlesReport(ctx, who, settings)
      default: return null
    }
  },

  async invoke(ctx, { capability, action, args }) {
    const finish = async () => { await ctx.resources.reload(); return 'accepted' as const }
    if (capability === name('pick') && action === 'again') { turn++; return finish() }
    if (!anilist.signedIn(ctx)) return 'declined'
    const entryOf = async (id: number) => {
      for (const type of ['ANIME', 'MANGA'] as const) { const entry = (await anilist.current(ctx, type)).find(({ media }) => media.id === id); if (entry) return entry }
    }
    const change = async (entry: Entry, to: Parameters<typeof anilist.save>[2]) => {
      try { await anilist.save(ctx, entry, to); problems.delete(entry.media.id) } catch (error) {
        if (anilist.isRefusal(error)) throw error
        ctx.log('warn', `AniList didn’t save it. ${error instanceof Error ? error.message : ''}`)
        problems.set(entry.media.id, ctx.now())
        await ctx.resources.reload()
        return 'declined' as const
      }
      return finish()
    }

    if (capability === name('pick') && action === 'start') {
      const entry = await entryOf(Number(args.id))
      if (!entry || entry.status !== 'PLANNING') return 'declined'
      return change(entry, { status: 'CURRENT', startedAt: fuzzy(ctx) })
    }
    if (capability === name('progress') && action === 'watched') {
      const [id, next] = String(args.mark).split(':').map(Number) as [number, number]
      const entry = await entryOf(id)
      if (!entry || !next) return 'declined'
      // Someone tapped twice, or on another display.
      if (entry.progress >= next) return finish()
      if (entry.progress !== next - 1) return 'declined'
      const last = next === all(entry.media), again = entry.status === 'REPEATING'
      return change(entry, {
        progress: next, ...entry.progress === 0 && !entry.startedAt.year && !again ? { startedAt: fuzzy(ctx) } : {},
        ...last ? { status: 'COMPLETED' as Status, ...again ? { repeat: entry.repeat + 1 } : { completedAt: fuzzy(ctx) } } : {},
      })
    }
    return 'declined'
  },

  async calendar(ctx, { key, start, end, zone, maxItems }) {
    const who = await anilist.person(ctx)
    const shows = key === 'popular' ? await anilist.popular(ctx) : watching(await anilist.current(ctx, 'ANIME')).map(({ media }) => media.id)
    const found = await anilist.airing(ctx, shows, Date.parse(ctx.time.midnight(start, zone)), Date.parse(ctx.time.midnight(end, zone)))
    return { events: found.slice(0, maxItems).map(eventOf(who)) }
  },

  async browse(ctx, { path }) {
    if (path === null) return { collections: await Promise.all(albums.map(async ({ kind, label }) => { const found = await album(ctx, kind); return { kind, label, count: found.length, path: kind, ...(found[0] ? { thumbnail: found[0].bannerImage! } : {}) } })) }
    const who = await anilist.person(ctx)
    return { photos: (await album(ctx, path)).map(({ id, bannerImage, title }) => ({ id: String(id), image: bannerImage!, label: anilist.titleOf(title, who) })) }
  },

  async resolve(ctx, { picks }) {
    const photos = new Map<string, RuntimePhoto>()
    for (const { kind } of picks) for (const { id, bannerImage } of await album(ctx, kind)) photos.set(String(id), { id: String(id), width: 1900, height: 400, image: bannerImage! })
    return { photos: [...photos.values()] }
  },
})
