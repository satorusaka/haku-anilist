// Runs the module in Haku's own sandbox against a made-up AniList.
import assert from 'node:assert/strict'
import test from 'node:test'
import { ModuleError, startModule } from 'haku-sdk/testing'

const now = '2026-12-26T04:00:00.000Z', at = Date.parse(now) / 1000, hour = 3600, day = 24 * hour
const none = { year: null, month: null, day: null }
const media = (id: number, english: string, change: object = {}) => ({
  id, type: 'ANIME', title: { romaji: `${english} (romaji)`, english, native: null }, format: 'TV', status: 'RELEASING', isAdult: false, genres: ['Drama'], popularity: id, averageScore: 80,
  episodes: 12, chapters: null, volumes: null, duration: 24, startDate: { year: 2026, month: 10, day: 3 }, nextAiringEpisode: null, coverImage: { large: `https://s4.anilist.co/${id}.jpg` }, bannerImage: null,
  relations: { edges: [] }, ...change,
})
const entry = (id: number, status: string, progress: number, of: object, change: object = {}) =>
  ({ id: id + 1000, status, progress, score: 0, repeat: 0, updatedAt: at - id * hour, createdAt: at - 90 * day, startedAt: { year: 2026, month: 10, day: 4 }, completedAt: none, media: of, ...change })

const kestrel = media(1, 'Kestrel', { nextAiringEpisode: { episode: 12, airingAt: at + 6 * hour }, bannerImage: 'https://s4.anilist.co/banner1.jpg' })
const foxes = media(2, 'Paper Foxes', { status: 'FINISHED' }), moss = media(3, 'Moss', { nextAiringEpisode: { episode: 5, airingAt: at + 2 * day } })
const ferry = media(4, 'Night Ferry', { status: 'FINISHED', format: 'MOVIE', episodes: 1, averageScore: 91, genres: ['Mystery'] })
const tide = media(5, 'Low Tide', { status: 'NOT_YET_RELEASED', startDate: { year: 2027, month: 1, day: 23 } })
const finished = media(6, 'Salt & Cedar', { status: 'FINISHED', genres: ['Drama', 'Mystery'], relations: { edges: [{ relationType: 'SEQUEL', node: { id: 7, type: 'ANIME', status: 'NOT_YET_RELEASED' } }] } })
const sequel = media(7, 'Salt & Cedar II', { status: 'NOT_YET_RELEASED', startDate: { year: 2027, month: 4, day: null } })
const adult = media(8, 'Hidden', { isAdult: true, nextAiringEpisode: { episode: 2, airingAt: at + hour } })
const manga = media(9, 'Harbour Lights', { type: 'MANGA', format: 'MANGA', episodes: null, coverImage: { large: null } })

const active = () => [
  { name: 'Watching', isCustomList: false, entries: [entry(1, 'CURRENT', 9, { ...kestrel }), entry(2, 'CURRENT', 11, { ...foxes }), entry(3, 'CURRENT', 4, { ...moss }), entry(8, 'CURRENT', 0, adult)] },
  { name: 'Planning', isCustomList: false, entries: [entry(4, 'PLANNING', 0, { ...ferry }, { startedAt: none }), entry(5, 'PLANNING', 0, { ...tide }, { startedAt: none })] },
  { name: 'With Robin', isCustomList: true, entries: [entry(1, 'CURRENT', 9, { ...kestrel }), entry(4, 'PLANNING', 0, { ...ferry })] },
]
const midnight = (ago: number) => Date.UTC(2026, 11, 26 - ago) / 1000
const viewer = {
  id: 77, name: 'robin', options: { titleLanguage: 'ENGLISH' }, mediaListOptions: { scoreFormat: 'POINT_10' },
  statistics: { anime: { count: 213, minutesWatched: 69_408, episodesWatched: 3127, meanScore: 76.2 }, manga: { count: 61, chaptersRead: 5840, volumesRead: 412 } },
  stats: { activityHistory: [{ date: midnight(0), amount: 3 }, { date: midnight(1), amount: 1 }, { date: midnight(2), amount: 9 }, { date: midnight(4), amount: 2 }] },
}

type Asked = { query: string; variables: Record<string, any>; token?: string }
type Fake = { token?: string; answer?: (asked: Asked) => Response | Promise<Response> | undefined; done?: object[]; limits?: object }
const refused = (status: number, message: string, headers = {}) => Response.json({ data: null, errors: [{ message, status }] }, { status, headers })

async function start({ token, answer, limits, done = [entry(6, 'COMPLETED', 12, finished, { completedAt: { year: 2026, month: 12, day: 1 } })] }: Fake = {}) {
  const asked: Asked[] = []
  const module = await startModule({
    settings: { username: 'robin', ...token ? { token } : {} }, now, timeZone: 'Asia/Singapore', limits,
    respond: request => {
      const one: Asked = { ...JSON.parse(request.body!), token: request.headers.authorization }
      asked.push(one)
      const { query, variables } = one, data = (data: object) => Response.json({ data }), page = (Page: object) => data({ Page })
      const given = answer?.(one)
      if (given) return given
      if (query.includes('SaveMediaListEntry')) {
        const { mediaId, ...change } = variables, before = active().flatMap(({ entries }) => entries).find(({ media }) => (media as { id: number }).id === mediaId)!
        const { media: _, ...saved } = { ...before, ...change }
        return data({ SaveMediaListEntry: saved })
      }
      if (query.includes('notifications(')) return data({ Viewer: { unreadNotificationCount: 2 }, Page: { notifications: [
        { __typename: 'AiringNotification', id: 1, type: 'AIRING', createdAt: at - hour, episode: 11, media: kestrel }, { __typename: 'FollowingNotification', id: 2, type: 'FOLLOWING', createdAt: at - day, user: { name: 'kit', avatar: { medium: null } } }, {},
      ] } })
      if (query.includes('activities(')) return page({ activities: [
        { id: 1, status: 'watched episode', progress: '3 - 5', createdAt: at - 720, user: { id: 5, name: 'sam', avatar: { medium: null } }, media: moss },
        { id: 2, status: 'completed', progress: null, createdAt: at - hour, user: { id: 77, name: 'robin', avatar: { medium: null } }, media: foxes }, { id: 3, status: 'completed', progress: null, createdAt: at - hour, user: { id: 6, name: 'kit', avatar: { medium: null } }, media: adult },
      ] })
      if (query.includes('Viewer {')) return data({ Viewer: viewer })
      if (query.includes('favourites {')) return data({ User: { favourites: { anime: { nodes: [kestrel] }, manga: { nodes: [manga] } } } })
      if (query.includes('User(name')) return data({ User: viewer })
      if (query.includes('MediaListCollection')) return data({ MediaListCollection: { hasNextChunk: false, lists: variables.type === 'MANGA' ? variables.in.includes('CURRENT') ? [{ name: 'Reading', isCustomList: false, entries: [entry(9, 'CURRENT', 42, manga)] }] : []
        : variables.in.includes('CURRENT') ? active() : [{ name: 'Completed', isCustomList: false, entries: done }] } })
      if (query.includes('airingSchedules')) return page({ pageInfo: { hasNextPage: false }, airingSchedules: [
        { id: 50, episode: 11, airingAt: at - 13 * hour, media: kestrel }, { id: 51, episode: 12, airingAt: at + 6 * hour, media: kestrel }, { id: 52, episode: 5, airingAt: at + 2 * day, media: moss },
      ].filter(({ airingAt }) => airingAt > variables.from && airingAt < variables.to) })
      if (query.includes('isBirthday')) return page({ characters: [{ id: 3, name: { userPreferred: 'Ilse Varga', first: 'Ilse' }, image: { large: null }, media: { nodes: [manga] } }, { id: 4, name: { userPreferred: 'Nobody', first: null }, image: { large: null }, media: { nodes: [] } }] })
      if (query.includes('description')) return data({ Media: { description: 'A <i>ferry</i> that<br>never lands.<br><br>(Source: Someone)' } })
      if (query.includes('id_in')) return page({ media: variables.in.includes(7) ? [sequel] : [] })
      if (query.includes('media(')) return page({ media: [kestrel, foxes, moss, ferry, finished] })
      return refused(400, 'The test does not know this question')
    },
  })
  return Object.assign(module, { asked })
}
type Module = Awaited<ReturnType<typeof start>>
const name = (capability: string) => `satorusaka.anilist.${capability}.v1`
const read = async (module: Module, key: string, capability: string) => (await module.refresh([key])).find(found => found.capability === name(capability))!.value as any
const report = async (module: Module, key: string, capability: string, settings: Parameters<Module['report']>[2]) => await module.report(key, name(capability), settings) as any
const fails = (work: Promise<unknown>, pattern: RegExp) => assert.rejects(work, error => error instanceof ModuleError && pattern.test(error.message))
const titles = ({ items }: { items: { title: string }[] }) => items.map(({ title }) => title)
const saves = ({ asked }: Module) => asked.filter(({ query }) => query.includes('mutation')).map(({ variables }) => variables)

test('lists a profile without a token, and Friends and Updates only with one', async () => {
  await using open = await start()
  const parts = (module: Module) => module.resources.filter(({ partOf }) => !partOf).map(({ key }) => key)
  await open.catalog()
  assert.deepEqual(parts(open), ['me', 'soon', 'profile', 'popular', 'discover', 'birthdays'])
  await open.refresh()
  assert.ok(open.asked.every(({ token }) => token === undefined))
  await using signedIn = await start({ token: 'made-up-token' })
  await signedIn.catalog()
  assert.ok(parts(signedIn).includes('social'))
  await signedIn.refresh()
  assert.ok(signedIn.asked.every(({ token }) => token === 'Bearer made-up-token'))
})

test('names the next episode of what someone watches, in the title language they chose', async () => {
  await using module = await start()
  await module.catalog()
  assert.deepEqual(await read(module, 'me', 'next'), { count: 2, title: 'Kestrel', note: 'Ep 12 · Final', short: 'Ep 12', at: '2026-12-26T10:00:00.000Z', still: 'https://s4.anilist.co/banner1.jpg' })
})

test('reports the week from the household’s midnight, and leaves out what is for adults', async () => {
  await using module = await start()
  await module.catalog()
  const { count, today, items } = await read(module, 'me', 'schedule')
  assert.deepEqual([count, today], [2, 1])
  assert.deepEqual(items.map(({ title, note, later }: any) => [title, note, later]), [['Kestrel', 'Episode 12 · final', false], ['Moss', 'Episode 5', true]])
  assert.doesNotMatch(JSON.stringify(await module.refresh()), /Hidden/)
})

test('puts what can be watched now first, then what airs soonest', async () => {
  await using module = await start({ token: 'made-up-token' })
  await module.catalog()
  const { behind, items } = await read(module, 'me', 'progress')
  assert.equal(behind, 3)
  assert.deepEqual(items.map(({ title, note, next, ready }: any) => [title, note, next, ready]), [
    ['Kestrel', 'Ep 10 next · 2 behind', 'Ep 10', true], ['Paper Foxes', 'Last ep next · 11 of 12', 'Ep 12', true], ['Moss', 'Ep 5 airs Monday', 'Ep 5', false],
  ])
  assert.deepEqual(titles(await report(module, 'me', 'progress', { type: 'anime', sort: 'left', hide: true })), ['Paper Foxes', 'Kestrel'])
  assert.deepEqual((await report(module, 'me', 'progress', { type: 'manga', sort: 'recent', hide: false })).items[0].note, 'Ch 43 next')
})

test('has no buttons without a token', async () => {
  await using module = await start()
  await module.catalog()
  assert.ok((await read(module, 'me', 'progress')).items.every(({ ready }: any) => !ready))
  assert.equal((await read(module, 'me', 'pick')).items[0].ready, false)
  assert.equal(await module.invoke({ key: 'me', capability: name('progress'), action: 'watched', args: { mark: '1:10' } }), 'declined')
  assert.deepEqual(saves(module), [])
})

test('marks the episode the button named once, also when two displays tap it', async () => {
  await using module = await start({ token: 'made-up-token' })
  await module.catalog()
  const tap = (mark: string) => module.invoke({ key: 'me', capability: name('progress'), action: 'watched', args: { mark } })
  assert.equal(await tap('1:10'), 'accepted')
  assert.equal(await tap('1:10'), 'accepted')
  assert.equal(await tap('1:12'), 'declined')
  assert.deepEqual(saves(module), [{ mediaId: 1, progress: 10 }])
  assert.equal((await read(module, 'me', 'progress')).items[0].next, 'Ep 11')
})

test('the last episode completes a title', async () => {
  await using module = await start({ token: 'made-up-token' })
  await module.catalog()
  assert.equal(await module.invoke({ key: 'me', capability: name('progress'), action: 'watched', args: { mark: '2:12' } }), 'accepted')
  assert.deepEqual(saves(module), [{ mediaId: 2, progress: 12, status: 'COMPLETED', completedAt: { year: 2026, month: 12, day: 26 } }])
})

test('says so on the row when AniList doesn’t save', async () => {
  await using module = await start({ token: 'made-up-token', answer: ({ query }) => query.includes('mutation') ? refused(500, 'Internal Server Error') : undefined })
  await module.catalog()
  assert.equal(await module.invoke({ key: 'me', capability: name('progress'), action: 'watched', args: { mark: '1:10' } }), 'declined')
  const [row] = (await read(module, 'me', 'progress')).items
  assert.deepEqual([row.note, row.next], ['AniList didn’t save that', 'Ep 10'])
})

test('picks a planned title that is out, and starts it', async () => {
  await using module = await start({ token: 'made-up-token' })
  await module.catalog()
  const { count, title, detail, about, score } = await read(module, 'me', 'pick')
  assert.deepEqual([count, title, detail, about, score], [1, 'Night Ferry', 'Movie · Mystery', 'A ferry that never lands.', '91%'])
  assert.equal((await report(module, 'me', 'pick', { type: 'anime', kind: 'series' })).count, 0)
  assert.equal(await module.invoke({ key: 'me', capability: name('pick'), action: 'start', args: { id: '4' } }), 'accepted')
  assert.deepEqual(saves(module), [{ mediaId: 4, status: 'CURRENT', startedAt: { year: 2026, month: 12, day: 26 } }])
})

test('filters and sorts My list by each widget’s settings', async () => {
  await using module = await start()
  await module.catalog()
  const ask = (settings: object) => report(module, 'me', 'titles', { type: 'anime', lists: ['current'], custom: '', sort: 'title', reverse: false, formats: [], airing: [], genres: [], ...settings })
  assert.deepEqual(titles(await ask({})), ['Kestrel', 'Moss', 'Paper Foxes'])
  assert.deepEqual(titles(await ask({ reverse: true })), ['Paper Foxes', 'Moss', 'Kestrel'])
  assert.deepEqual(titles(await ask({ airing: ['finished'] })), ['Paper Foxes'])
  assert.deepEqual(titles(await ask({ lists: ['current', 'planning', 'completed'], genres: ['Mystery'] })), ['Night Ferry', 'Salt & Cedar'])
  assert.deepEqual(titles(await ask({ lists: ['planning'], formats: ['movie'] })), ['Night Ferry'])
  const own = await ask({ lists: [], custom: 'with robin' })
  assert.deepEqual([own.label, own.count, titles(own)], ['With Robin', 2, ['Kestrel', 'Night Ferry']])
  assert.equal((await ask({ type: 'manga' })).label, 'Reading')
})

test('reads finished titles only for who asks for them', async () => {
  await using module = await start()
  await module.catalog()
  await read(module, 'me', 'titles')
  const long = () => module.asked.filter(({ variables }) => variables.in?.includes?.('COMPLETED')).length
  assert.equal(long(), 0)
  await report(module, 'me', 'titles', { type: 'anime', lists: ['completed'] })
  await report(module, 'me', 'titles', { type: 'anime', lists: ['dropped'] })
  assert.equal(long(), 1)
})

test('counts down to what is planned, and to sequels of what someone finished', async () => {
  await using module = await start()
  await module.catalog()
  assert.deepEqual((await read(module, 'soon', 'soon')).items.map(({ title, detail, amount, unit }: any) => [title, detail, amount, unit]), [
    ['Low Tide', 'TV · 23 January', '28', 'days'], ['Salt & Cedar II', 'Sequel · April', '4', 'months'],
  ])
})

test('fills Discover’s rows, with a place left empty where there is no title', async () => {
  await using module = await start()
  await module.catalog()
  const { label, items, rows } = await report(module, 'discover', 'shelf', { shelf: 'top' })
  assert.deepEqual([label, items.length, rows.length], ['Top rated', 4, 2])
  assert.deepEqual(Object.values(rows[1]).filter(value => value === null).length, 3)
  assert.equal((await report(module, 'discover', 'shelf', { shelf: 'favourites' })).items[1].poster, null)
})

test('reports stats, the streak and twenty weeks of days', async () => {
  await using module = await start()
  await module.catalog()
  const { days, episodes, score, chapters, genres } = await read(module, 'profile', 'stats')
  assert.deepEqual([days, episodes, score, chapters, genres[0]], [48.2, 3127, 7.6, 5840, { name: 'Drama', count: 4, share: 100 }])
  const { streak, week, weeks } = await read(module, 'profile', 'activity')
  assert.deepEqual([streak, week, weeks.length], [3, 15, 20])
  // 26 December 2026 is a Saturday, so Sunday is still to come.
  assert.deepEqual([weeks[19].d6, weeks[19].d2, weeks[19].d3, weeks[0].d0], [-1, 0, 4, 0])
  assert.ok(weeks[19].d4 < weeks[19].d5 && weeks[19].d5 < weeks[19].d3)
})

test('reports friends and updates, without the person’s own activity', async () => {
  await using module = await start({ token: 'made-up-token' })
  await module.catalog()
  const { items } = await read(module, 'social', 'friends')
  assert.deepEqual(items.map(({ person, did, title }: any) => [person, did, title]), [['sam', 'watched eps 3–5', 'Moss']])
  const updates = await read(module, 'social', 'updates')
  assert.deepEqual([updates.unread, updates.items.map(({ title, note }: any) => [title, note])], [2, [['Kestrel', 'Episode 11 aired'], ['kit', 'Followed you']]])
})

test('answers calendars, birthdays and backgrounds', async () => {
  await using module = await start()
  await module.catalog()
  assert.deepEqual((await module.calendar('me', '2026-12-26', '2027-01-02')).events.map(({ title }) => title), ['Kestrel · Ep 12', 'Moss · Ep 5'])
  assert.deepEqual((await read(module, 'birthdays', 'birthdays')).items.map(({ name, from }: any) => [name, from]), [['Ilse Varga', 'Harbour Lights']])
  const { photos } = await module.photos.resolve([{ kind: 'watching', id: null } as never])
  assert.deepEqual(photos.map(({ id }) => id), ['1'])
})

test('waits as long as AniList says, and keeps the last lists meanwhile', async () => {
  let busy = false
  await using module = await start({ answer: () => busy ? refused(429, 'Too Many Requests.', { 'retry-after': '90' }) : undefined })
  await module.catalog()
  await module.refresh()
  busy = true
  module.advance(6 * 60_000)
  const before = module.asked.length
  assert.equal((await read(module, 'me', 'next')).title, 'Kestrel')
  assert.equal(module.asked.length, before + 1)
})

test('starts while AniList is busy, and fills in once it answers', async () => {
  let busy = true
  await using module = await start({ token: 'made-up-token', answer: () => busy ? refused(429, 'Too Many Requests.', { 'retry-after': '60' }) : undefined })
  await module.catalog()
  assert.ok(module.resources.some(({ key }) => key === 'social'))
  await fails(module.refresh(['me']), /wait/)
  assert.equal(module.asked.length, 1)
  busy = false
  module.advance(61_000)
  assert.equal((await read(module, 'me', 'next')).title, 'Kestrel')
})

test('asks little when it starts, and reads the rest when Haku asks again', async () => {
  await using module = await start({ token: 'made-up-token' })
  await module.catalog()
  const keys = (found: { key: string }[]) => new Set(found.map(({ key }) => key.split('/')[0]))
  assert.deepEqual(keys(await module.refresh()), new Set(['me']))
  assert.ok(module.asked.length <= 5, `${module.asked.length} requests`)
  assert.deepEqual(keys(await module.refresh()), new Set(['me', 'soon', 'profile', 'social', 'popular', 'discover', 'birthdays']))
})

test('asks again after an answer that came too late for its call', async () => {
  let slow = false
  const module = await start({ limits: { wallMs: 1000 }, answer: ({ query }) => {
    if (!slow || !query.includes('isBirthday')) return undefined
    slow = false
    return new Promise(resolve => { setTimeout(() => resolve(Response.json({ data: { Page: { characters: [] } } })), 1300) })
  } })
  try {
    await module.catalog()
    slow = true
    await assert.rejects(module.refresh(['birthdays']), /No answer within/)
    module.advance(60_000)
    assert.equal((await module.refresh(['birthdays'])).length, 1)
  } finally { module.stop() }
})

test('says who it can’t find, which profile is private and when a token has ended', async () => {
  await using nobody = await start({ answer: () => refused(404, 'Not Found.') })
  await fails(nobody.catalog(), /nobody called robin/)
  await using closed = await start({ answer: () => refused(404, 'Private User') })
  await fails(closed.catalog(), /private/)
  await using ended = await start({ token: 'made-up-token', answer: () => refused(400, 'Invalid token') })
  await assert.rejects(ended.catalog(), error => error instanceof ModuleError && /last a year/.test(error.keyRejected ?? ''))
})

test('reads a list of three thousand within Haku’s limits', async () => {
  const many = Array.from({ length: 500 }, (_, index) => index)
  let pages = 0
  await using module = await start({ answer: ({ query, variables }) => {
    if (!query.includes('MediaListCollection') || !variables.in.includes('COMPLETED') || variables.type !== 'ANIME') return
    pages++
    return Response.json({ data: { MediaListCollection: { hasNextChunk: variables.page < 6, lists: [{ name: 'Completed', isCustomList: false, entries: many.map(index => entry(10_000 + variables.page * 500 + index, 'COMPLETED', 12, media(10_000 + variables.page * 500 + index, `Title ${index}`, { status: 'FINISHED' }))) }] } } })
  } })
  await module.catalog()
  for (let call = 0; call < 3; call++) await module.refresh(['profile']).catch(() => {})
  assert.equal(pages, 6)
  assert.equal((await report(module, 'me', 'titles', { type: 'anime', lists: ['completed'] })).count, 3000)
})
