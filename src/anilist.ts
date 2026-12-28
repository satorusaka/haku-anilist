// AniList's API: what the module asks for, and how often.
import type { RuntimeContext } from 'haku-sdk/runtime'

export type Settings = { username: string }
export type Context = RuntimeContext<Settings>
export type Kind = 'ANIME' | 'MANGA'
export type Status = 'CURRENT' | 'PLANNING' | 'COMPLETED' | 'PAUSED' | 'DROPPED' | 'REPEATING'
export type FuzzyDate = { year: number | null; month: number | null; day: number | null }
type Titles = { romaji: string | null; english: string | null; native: string | null }
export type Media = {
  id: number; type: Kind; title: Titles; format: string | null; status: string; isAdult: boolean; genres: string[]; popularity: number; averageScore: number | null
  episodes: number | null; chapters: number | null; volumes: number | null; duration: number | null; startDate: FuzzyDate
  nextAiringEpisode: { episode: number; airingAt: number } | null; coverImage: { large: string | null }; bannerImage: string | null
  relations?: { edges: { relationType: string; node: { id: number; type: Kind; status: string } }[] }
}
export type Entry = {
  id: number; status: Status; progress: number; score: number; repeat: number; updatedAt: number; createdAt: number
  startedAt: FuzzyDate; completedAt: FuzzyDate; media: Media
  /** The person's own lists it is on. */
  custom: string[]
}
export type Person = {
  id: number; name: string; options: { titleLanguage: string } | null; mediaListOptions: { scoreFormat: string } | null
  statistics: { anime: { count: number; minutesWatched: number; episodesWatched: number; meanScore: number }; manga: { count: number; chaptersRead: number; volumesRead: number } }
  stats: { activityHistory: { date: number; amount: number }[] | null } | null
}
export type Airing = { id: number; episode: number; airingAt: number; media: Media }
export type Character = { id: number; name: { userPreferred: string; first: string | null }; image: { large: string | null }; media: { nodes: { isAdult: boolean; title: Titles }[] } }
export type ListActivity = { id: number; status: string; progress: string | null; createdAt: number; user: { id: number; name: string; avatar: { medium: string | null } } | null; media: Media | null }
export type Notification = {
  __typename: string; id: number; type: string; createdAt: number; episode?: number; user?: { name: string; avatar: { medium: string | null } } | null; media?: Media | null
}

const second = 1_000, minute = 60 * second, hour = 60 * minute, day = 24 * hour
const url = 'https://graphql.anilist.co'
const date = '{ year month day }'
const media = `id type title { romaji english native } format status isAdult genres popularity averageScore episodes chapters volumes duration startDate ${date} coverImage { large }`
/** What isn't finished also has a next episode, and a banner for a tile or a background. */
const going = `${media} nextAiringEpisode { episode airingAt } bannerImage`
const entry = `id status progress score repeat updatedAt createdAt startedAt ${date} completedAt ${date}`

/** AniList knows nobody by that name, or the title is gone. */
class Missing extends Error {}
/** What AniList refuses the token for, which stops the connection. */
const refusals = new WeakSet<object>()
export const isRefusal = (error: unknown) => typeof error === 'object' && error !== null && refusals.has(error)

/** AniList takes 30 requests a minute, and says how long to wait after that. */
export class Busy extends Error {}
/** Kept in the store too, because a connection that starts again would otherwise ask at once. */
let waitUntil: number | undefined

async function ask<T>(ctx: Context, query: string, variables: object = {}): Promise<T> {
  waitUntil ??= await ctx.store.get<number>('waitUntil') ?? 0
  if (ctx.now() < waitUntil) throw new Busy('AniList asked Haku to wait before asking again.')
  const response = await ctx.fetch(url, {
    method: 'POST', body: JSON.stringify({ query, variables }),
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(ctx.hasSecret('token') ? { Authorization: `Bearer ${ctx.secret('token')}` } : {}) },
  })
  if (response.status === 429) {
    waitUntil = ctx.now() + (Number(response.headers['retry-after']) || 60) * second
    await ctx.store.set('waitUntil', waitUntil)
    throw new Busy('AniList gets too many requests from here. Haku asks again in a minute.')
  }
  const answer = await response.json<{ data: T | null; errors?: { message: string }[] }>().catch(() => undefined)
  const problem = answer?.errors?.[0]?.message
  if (ctx.hasSecret('token') && (response.status === 401 || problem === 'Invalid token')) {
    const refusal = ctx.keyRejected('AniList doesn’t accept this token. They last a year.')
    refusals.add(refusal)
    throw refusal
  }
  if (problem === 'Private User') throw new Error('This profile is private. Add a token to show it.')
  if (response.status === 404) throw new Missing('AniList can’t find this.')
  if (!response.ok || !answer?.data) throw new Error(problem ? `AniList says: ${problem.slice(0, 120)}` : `AniList answered ${response.status}.`)
  return answer.data
}

type Kept = { at: number; value: unknown }
const kept = new Map<string, Kept>()
const pending = new Map<string, { at: number; loading: Promise<unknown> }>()
/** The longest a call may take. Haku then ends it and drops the answers still on their way, so what it asked never arrives. */
const callMs = 15 * second

/** What was asked before, until it is `age` old. When AniList doesn't answer, the old answer does for another minute. */
async function keep<T>(ctx: Context, key: string, age: number, load: () => Promise<T>): Promise<T> {
  const old = kept.get(key)
  if (old && ctx.now() - old.at < age) return old.value as T
  const asked = pending.get(key)
  let loading = asked && ctx.now() - asked.at < callMs ? asked.loading as Promise<T> : undefined
  if (!loading) {
    const mine = load().then(value => { kept.set(key, { at: ctx.now(), value }); return value }, error => {
      if (!old || isRefusal(error)) throw error
      old.at = ctx.now() - age + minute
      return old.value as T
    }).finally(() => { if (pending.get(key)?.loading === mine) pending.delete(key) })
    pending.set(key, { at: ctx.now(), loading: mine })
    loading = mine
  }
  return loading
}
const forget = (start: string) => { for (const key of kept.keys()) if (key.startsWith(start)) kept.delete(key) }

export const signedIn = (ctx: Context) => ctx.hasSecret('token')

/** The person the token belongs to, or the one named. */
export function person(ctx: Context): Promise<Person> {
  const own = signedIn(ctx), name = ctx.settings.username.trim().replace(/^@/, '')
  return keep(ctx, `person:${own}:${name}`, 30 * minute, async () => {
    const fields = 'id name options { titleLanguage } mediaListOptions { scoreFormat } statistics { anime { count minutesWatched episodesWatched meanScore } manga { count chaptersRead volumesRead } } stats { activityHistory { date amount } }'
    try {
      return own ? (await ask<{ Viewer: Person }>(ctx, `{ Viewer { ${fields} } }`)).Viewer
        : (await ask<{ User: Person }>(ctx, `query ($name: String) { User(name: $name) { ${fields} } }`, { name })).User
    } catch (error) {
      throw error instanceof Missing ? new Error(`AniList knows nobody called ${name}.`) : error
    }
  })
}

/** A title in the language the person chose on AniList. */
export function titleOf(title: Titles, who: Pick<Person, 'options'>) {
  const language = who.options?.titleLanguage.split('_')[0]!.toLowerCase() as keyof Titles | undefined
  return ((language && title[language]) ?? title.romaji ?? title.english ?? title.native ?? 'Untitled').slice(0, 80)
}

const active: Status[] = ['CURRENT', 'REPEATING', 'PLANNING', 'PAUSED'], done: Status[] = ['COMPLETED', 'DROPPED']
const chunk = 500

/** Long lists that a call left half read. */
const halfway = new Map<string, { page: number; found: Map<number, Entry> }>()

/** Reads at most `pages` pages in one call, because Haku stops a call that computes for too long. The next call goes on. */
async function readLists(ctx: Context, type: Kind, statuses: Status[], pages = Infinity): Promise<Entry[]> {
  const { id } = await person(ctx), key = `${type}:${statuses.join()}`
  const { page: from, found } = halfway.get(key) ?? { page: 1, found: new Map<number, Entry>() }
  halfway.delete(key)
  const fields = statuses === active ? going : `${media} nextAiringEpisode { episode airingAt }`, relations = type === 'ANIME' ? 'relations { edges { relationType node { id type status } } }' : ''
  for (let page = from, more = true; more; page++) {
    if (page - from >= pages) {
      halfway.set(key, { page, found })
      throw new Error('Still reading a long list. The rest comes with the next refresh.')
    }
    const { MediaListCollection: lists } = await ask<{ MediaListCollection: { hasNextChunk: boolean; lists: { name: string; isCustomList: boolean; entries: Omit<Entry, 'custom'>[] }[] } }>(ctx,
      `query ($id: Int, $type: MediaType, $in: [MediaListStatus], $page: Int) { MediaListCollection(userId: $id, type: $type, status_in: $in, chunk: $page, perChunk: ${chunk}) { hasNextChunk lists { name isCustomList entries { ${entry} media { ${fields} ${relations} } } } } }`,
      { id, type, in: statuses, page })
    for (const { name, isCustomList, entries } of lists.lists) for (const one of entries) {
      if (one.media.isAdult) continue
      const known = found.get(one.id) ?? { ...one, custom: [] }
      if (isCustomList) known.custom.push(name)
      found.set(one.id, known)
    }
    more = lists.hasNextChunk
  }
  return [...found.values()]
}

/** What the person is watching, reading or planning, or has set aside. */
export async function current(ctx: Context, type: Kind): Promise<Entry[]> {
  const key = `list:${type}:active`
  const before = kept.get(key)?.value as Entry[] | undefined
  const now = await keep(ctx, key, 5 * minute, () => readLists(ctx, type, active))
  // Something that left these lists is probably finished, so that list is old.
  if (before && before !== now) {
    const still = new Set(now.map(({ id }) => id))
    if (before.some(({ id }) => !still.has(id))) forget(`list:${type}:done`)
  }
  return now
}
/** What they finished or dropped. The long one, and it seldom changes. */
export const finished = (ctx: Context, type: Kind, pages?: number) => keep(ctx, `list:${type}:done`, hour, () => readLists(ctx, type, done, pages))

const pageOf = <T>(ctx: Context, field: string, variables: object = {}, declared = '') =>
  ask<{ Page: T }>(ctx, `${declared ? `query (${declared}) ` : ''}{ Page(perPage: 50) { ${field} } }`, variables).then(({ Page }) => Page)

/** The episodes of these shows between two times, earliest first. */
export async function airing(ctx: Context, shows: number[], from: number, to: number): Promise<Airing[]> {
  if (!shows.length) return []
  const found: Airing[] = []
  for (let page = 1; page <= 4; page++) {
    const { Page } = await ask<{ Page: { pageInfo: { hasNextPage: boolean }; airingSchedules: Airing[] } }>(ctx,
      `query ($in: [Int], $from: Int, $to: Int, $page: Int) { Page(page: $page, perPage: 50) { pageInfo { hasNextPage } airingSchedules(mediaId_in: $in, airingAt_greater: $from, airingAt_lesser: $to, sort: TIME) { id episode airingAt media { ${going} } } } }`,
      { in: shows, from: Math.floor(from / second) - 1, to: Math.floor(to / second), page })
    found.push(...Page.airingSchedules)
    if (!Page.pageInfo.hasNextPage) break
  }
  return found.filter(({ media }) => !media.isAdult)
}

/** The shows on air that most people follow. AniList's whole schedule is mostly titles few have heard of. */
export const popular = (ctx: Context) => keep(ctx, 'popular', 6 * hour, () =>
  pageOf<{ media: { id: number }[] }>(ctx, 'media(type: ANIME, status: RELEASING, sort: POPULARITY_DESC, isAdult: false) { id }').then(({ media }) => media.map(({ id }) => id)))

/** This week's episodes, from the start of today. */
export function week(ctx: Context, key: string, shows: number[]) {
  const today = Date.parse(ctx.time.midnight(ctx.time.date(ctx.now())))
  return keep(ctx, `week:${key}:${today}:${[...shows].sort((a, b) => a - b).join()}`, 15 * minute, () => { forget(`week:${key}:`); return airing(ctx, shows, today, today + 8 * day) })
}

export const shelves = {
  trending: 'Trending now', season: 'This season', upcoming: 'Next season', top: 'Top rated', manga: 'Popular manga', favourites: 'My favourites',
} as const
export type Shelf = keyof typeof shelves

/** A season as AniList files shows: by the quarter they start in. */
function season(ctx: Context, ahead: number) {
  const [year, month] = ctx.time.date(ctx.now()).split('-').map(Number) as [number, number]
  const quarter = Math.floor((month - 1) / 3) + ahead
  return `season: ${['WINTER', 'SPRING', 'SUMMER', 'FALL'][quarter % 4]}, seasonYear: ${year + Math.floor(quarter / 4)}`
}

export function onShelf(ctx: Context, shelf: Shelf): Promise<Media[]> {
  return keep(ctx, `shelf:${shelf}`, hour, async () => {
    if (shelf === 'favourites') {
      const { id } = await person(ctx)
      const { User } = await ask<{ User: { favourites: { anime: { nodes: Media[] }; manga: { nodes: Media[] } } } }>(ctx, `query ($id: Int) { User(id: $id) { favourites { anime(perPage: 25) { nodes { ${going} } } manga(perPage: 25) { nodes { ${going} } } } } }`, { id })
      return [...User.favourites.anime.nodes, ...User.favourites.manga.nodes].filter(({ isAdult }) => !isAdult)
    }
    const which = {
      trending: 'type: ANIME, sort: TRENDING_DESC', season: `type: ANIME, ${season(ctx, 0)}, sort: POPULARITY_DESC`, upcoming: `type: ANIME, ${season(ctx, 1)}, sort: POPULARITY_DESC`,
      top: 'type: ANIME, sort: SCORE_DESC', manga: 'type: MANGA, sort: POPULARITY_DESC',
    }[shelf]
    return (await pageOf<{ media: Media[] }>(ctx, `media(${which}, isAdult: false) { ${going} }`)).media
  })
}

/** Titles by id, such as the sequels of what the person watched. */
export const byId = (ctx: Context, ids: number[]) => ids.length ? keep(ctx, `ids:${ids.join()}`, 6 * hour, () => {
  forget('ids:')
  return pageOf<{ media: Media[] }>(ctx, `media(id_in: $in, sort: POPULARITY_DESC, isAdult: false) { ${going} }`, { in: ids }, '$in: [Int]').then(({ media }) => media)
}) : Promise.resolve([])

/** What a title is about, as plain text. */
export const about = (ctx: Context, id: number) => keep(ctx, `about:${id}`, day, async () => {
  forget('about:')
  const { Media } = await ask<{ Media: { description: string | null } }>(ctx, 'query ($id: Int) { Media(id: $id) { description(asHtml: false) } }', { id })
  return (Media.description ?? '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>|[_*~]{2,}|~!|!~/g, '').replace(/\(Source:[^)]*\)|\[Written by[^\]]*\]/gi, '').replace(/&(amp|quot|#0?39);/g, (_, code: string) => ({ amp: '&', quot: '"' })[code] ?? '’').replace(/\s+/g, ' ').trim()
})

export const birthdays = (ctx: Context) => keep(ctx, `birthdays:${ctx.time.date(ctx.now())}`, 6 * hour, () => {
  forget('birthdays:')
  return pageOf<{ characters: Character[] }>(ctx, 'characters(isBirthday: true, sort: FAVOURITES_DESC) { id name { userPreferred first } image { large } media(sort: POPULARITY_DESC, perPage: 1) { nodes { isAdult title { romaji english native } } } }')
    .then(({ characters }) => characters.filter(({ media: { nodes: [from] } }) => from && !from.isAdult))
})

/** What the people someone follows did last. */
export const following = (ctx: Context) => keep(ctx, 'following', 5 * minute, async () => {
  const { id } = await person(ctx)
  const { activities } = await pageOf<{ activities: ListActivity[] }>(ctx, `activities(isFollowing: true, type: MEDIA_LIST, sort: ID_DESC) { ... on ListActivity { id status progress createdAt user { id name avatar { medium } } media { ${going} } } }`)
  return activities.filter(({ user, media }) => user && user.id !== id && media && !media.isAdult)
})

const doer = 'id type createdAt user { name avatar { medium } }'
/** AniList's own notifications. Reading them here leaves them unread there. */
export const notifications = (ctx: Context) => keep(ctx, 'notifications', 5 * minute, async () => {
  const people = ['FollowingNotification', 'ActivityLikeNotification', 'ActivityReplyNotification', 'ActivityReplySubscribedNotification', 'ActivityReplyLikeNotification', 'ActivityMentionNotification', 'ActivityMessageNotification', 'ThreadCommentReplyNotification', 'ThreadCommentMentionNotification', 'ThreadCommentLikeNotification', 'ThreadLikeNotification']
  const { Viewer, Page } = await ask<{ Viewer: { unreadNotificationCount: number }; Page: { notifications: Notification[] } }>(ctx,
    `{ Viewer { unreadNotificationCount } Page(perPage: 30) { notifications(resetNotificationCount: false) { __typename ... on AiringNotification { id type createdAt episode media { ${going} } } ... on RelatedMediaAdditionNotification { id type createdAt media { ${going} } } ${people.map(name => `... on ${name} { ${doer} }`).join(' ')} } } }`)
  return { unread: Viewer.unreadNotificationCount, items: Page.notifications.filter(({ id, media }) => id && !media?.isAdult) }
})

/** Changes an entry on AniList, and in what is kept here, so the next report has it. */
export async function save(ctx: Context, one: Entry, change: Partial<Pick<Entry, 'progress' | 'status' | 'repeat' | 'startedAt' | 'completedAt'>>) {
  const { SaveMediaListEntry: saved } = await ask<{ SaveMediaListEntry: Omit<Entry, 'custom' | 'media'> }>(ctx,
    `mutation ($mediaId: Int, $progress: Int, $status: MediaListStatus, $repeat: Int, $startedAt: FuzzyDateInput, $completedAt: FuzzyDateInput) { SaveMediaListEntry(mediaId: $mediaId, progress: $progress, status: $status, repeat: $repeat, startedAt: $startedAt, completedAt: $completedAt) { ${entry} } }`,
    { mediaId: one.media.id, ...change })
  Object.assign(one, saved)
  forget('person:')
  if (saved.status === 'COMPLETED') forget(`list:${one.media.type}:`)
}
