// The person's numbers and days, and the people they follow.
import { add, artwork, capsule, compare, div, frame, group, icon, input, joined, level, mapClamp, modify, mul, paint, preview, rect, repeatList, scene, sceneSize, select, stack, sub, value, when } from 'haku-sdk/widgets'
import type { WidgetRef } from 'haku-sdk/widgets'
import { activity as activityCapability, friends as friendsCapability, most, stats as statsCapability, updates as updatesCapability } from './capabilities.ts'
import { apart, bar, brand, caption, column, count, face, is, line, lines, make, name, poster, quiet, row, scrolling, since, some, spread, titled, unless, wide } from './parts.ts'
import type { Item } from './parts.ts'
import * as sample from './sample.ts'

const stats = input('stats', statsCapability.name), s = stats.field
const number = (of: WidgetRef, label: string, digits = 0) => lines(0, value(of, { digits, typography: { size: 24, weight: 'light' } }), quiet(label, 11, 'secondary'))
const fact = (glyph: Parameters<typeof icon>[0], label: string, of: WidgetRef, digits = 0) => apart(8, line(6, level(icon(glyph, undefined, 15), 'secondary'), quiet(label, 12, 'secondary')), value(of, { digits, typography: { size: 13, weight: 'medium' } }))
const numbers = apart(8, number(s('days'), 'Days', 1), number(s('episodes'), 'Episodes'), number(s('titles'), 'Anime'), number(s('score'), 'Score', 1))

export const statsWidget = preview(make('stats', 'My stats', [stats], {
  '2x2': spread(4, brand('bar_chart'), fact('schedule', 'Days', s('days'), 1), fact('live_tv', 'Episodes', s('episodes')), fact('star', 'Score', s('score'), 1)),
  '4x2': spread(8, titled('bar_chart', 'My stats'), numbers, apart(8, ...([['chapters', 'chapters'], ['volumes', 'volumes'], ['series', 'manga']] as const).map(([key, label]) => line(4, count(s(key)), quiet(label, 12, 'secondary'))))),
  '4x4': spread(10, titled('bar_chart', 'My stats'), numbers, apart(8, number(s('chapters'), 'Chapters read'), number(s('volumes'), 'Volumes'), number(s('series'), 'Manga')),
    lines(8, quiet('Top genres', 12, 'secondary'), repeatList(s('genres'), { limit: most.genres, gap: 8, item: item => line(10, modify(line(0, quiet(item.name!, 12, 'secondary')), frame({ width: 84 })), wide(bar(item.share!, 6)), modify(stack({ axis: 'horizontal', justify: 'end' }, count(item.count!)), frame({ width: 32 }))) }))),
}), { at: sample.at, zone: sample.zone, reports: { stats: sample.stats } })

const activity = input('activity', activityCapability.name), a = activity.field
const gap = 3, pitch = div(add(sceneSize.height, gap), most.days)
/** A column of seven squares for each week, today's last. The more someone watched or read, the stronger the colour. */
const grid = modify(repeatList(a('weeks'), {
  limit: most.weeks, axis: 'horizontal', fill: true, gap,
  item: week => scene('fill', Array.from({ length: most.days }, (_, day) => {
    const amount = week[`d${day}`]!, square = (ink: string) => rect(0, mul(pitch, day), sceneSize.width, sub(pitch, gap), ink, 3.5)
    return [group([square('empty')], { opacity: select(compare('eq', amount, 0), 0.5, 0) }), group([square('accent')], { opacity: select(compare('gt', amount, 0), mapClamp(amount, 1, 4, 0.28, 1), 0) })]
  }).flat(), { equivalent: week.d0! }),
}), frame('fill'))

export const activityWidget = preview(make('activity', 'Activity', [activity], {
  '2x2': spread(4, brand('local_fire_department'), line(5, value(a('streak'), { digits: 0, typography: { size: 40, weight: 'light' } }), quiet('day streak', 12, 'secondary')), line(4, count(a('week')), quiet('this week', 12, 'secondary'))),
  '4x2': column(8, titled('local_fire_department', 'Activity', line(4, count(a('streak')), quiet('day streak', 12, 'secondary'))), grid),
}), { at: sample.at, zone: sample.zone, reports: { activity: sample.activity } })

const friends = input('friends', friendsCapability.name), f = friends.field
const lively = unless('group', 'Nothing new', f('count'))
const deed = (large: boolean) => (item: Item) => line(10, face(item.face!, large ? 36 : 30), wide(lines(1, name(item.title!), since(joined(' ', item.person!, item.did!), item.at!))), ...large ? [poster(item.poster!, 42, 4)] : [])

export const friendsWidget = preview(make('friends', 'Friends', [friends], {
  '2x2': artwork(lively(spread(4, apart(6, caption('group'), face(f('face'), 24)), lines(1, name(f('title'), 15), quiet(joined(' ', f('person'), f('did')), 11, 'secondary')))), { image: f('still'), fill: 'image', when: [some(f('count'))] }),
  '4x2': lively(column(4, titled('group', 'Friends'), scrolling(f('items'), most.friends, 5, deed(false)))),
  '4x3..4x8': lively(column(6, titled('group', 'Friends'), scrolling(f('items'), most.friends, 5, deed(true)))),
}), { at: sample.at, zone: sample.zone, reports: { friends: sample.friends } })

const updates = input('updates', updatesCapability.name), u = updates.field
const told = unless('notifications', 'No updates', u('count')), unread = when(count(u('unread')), some(u('unread')))
const glyphs = { aired: 'live_tv', added: 'fiber_new', like: 'favorite', follow: 'person_add', reply: 'chat_bubble' } as const
const update = (large: boolean) => (item: Item) => line(12, row(0, ...Object.entries(glyphs).map(([kind, glyph]) => when(paint(icon(glyph, undefined, 18), 'accent'), is(item.kind!, kind)))),
  wide(lines(1, name(item.title!), since(item.note!, item.at!))), ...large ? [when(poster(item.poster!, 42, 4), { field: item.poster!, present: true })] : [])

export const updatesWidget = preview(make('updates', 'Updates', [updates], {
  '2x1': capsule(line(12, icon('notifications', undefined, 24), lines(0, line(4, count(u('unread'), 15), name('new', 15)), quiet('on AniList', 12, 'secondary')))),
  '4x2': told(column(4, titled('notifications', 'Updates', unread), scrolling(u('items'), most.updates, 5, update(false)))),
  '4x3..4x8': told(column(6, titled('notifications', 'Updates', unread), scrolling(u('items'), most.updates, 5, update(true)))),
}), { at: sample.at, zone: sample.zone, reports: { updates: sample.updates } })
