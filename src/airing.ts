// What airs next, and this week.
import { artwork, capsule, clock, fitList, icon, input, joined, modify, padding, preview, repeatList, stack, text, value, when } from 'haku-sdk/widgets'
import type { WidgetNode, WidgetRef } from 'haku-sdk/widgets'
import { most, next as nextCapability, schedule as scheduleCapability } from './capabilities.ts'
import { apart, brand, caption, clockTime, column, count, firm, is, line, lines, make, name, poster, quiet, row, some, spread, titled, unless, wide } from './parts.ts'
import type { Item } from './parts.ts'
import * as sample from './sample.ts'

const next = input('next', nextCapability.name), n = next.field
const onAir = some(n('count')), nothingNext = is(n('count'), 0)
/** The countdown, and "Out now" for the hour after it. */
const left = (points: number, look: { level?: 'secondary'; weight?: 'regular' | 'medium'; style?: 'largest' }) => {
  const { weight = 'regular', style, ...ink } = look
  return row(0, when(value(n('at'), { format: 'duration', direction: 'until', ...style ? { style } : {}, typography: { size: points, weight }, ...ink }), { field: n('at'), after: clock.now }),
    when(text('Out now', 'body', { size: points, weight, lines: 1 }), { field: n('at'), after: clock.now, not: true }))
}
const tile = (gap: number, points: number, ...middle: WidgetNode[]) => capsule(line(gap, icon('live_tv', undefined, points), ...middle.map(node => when(node, onAir)), when(wide(name('Nothing airing', 14)), nothingNext)))
const about = line(4, quiet(n('note'), 12, 'secondary'), quiet('·', 12, 'secondary'), firm(clockTime(n('at'), 12)))
const still = (body: WidgetNode) => artwork(unless('event_available', 'Nothing airing', n('count'))(body), { image: n('still'), fill: 'image', when: [onAir] })

export const nextWidget = preview(make('next', 'Next episode', [next], {
  '2x1..3x1': tile(10, 22, wide(lines(0, name(n('title'), 14), left(12, { level: 'secondary', style: 'largest' })))),
  '4x1..6x1': tile(12, 24, wide(lines(0, name(n('title'), 14), quiet(joined(' · ', 'AniList', n('short')), 12, 'secondary'))), firm(left(14, { weight: 'medium' }))),
  '2x2': still(spread(4, caption('live_tv'), lines(1, left(15, { weight: 'medium' }), name(n('title')), about))),
  '4x2': still(spread(4, caption('live_tv', 'AniList · Next episode'), apart(12, wide(lines(1, name(n('title'), 17), about)), firm(left(18, { weight: 'medium' }))))),
}), { at: sample.at, zone: sample.zone, reports: { next: sample.next } })

const schedule = input('schedule', scheduleCapability.name), s = schedule.field
const week = unless('event_busy', 'Nothing this week', s('count'))
const day = (at: WidgetRef) => value(at, { format: 'weekday', level: 'tertiary', typography: { size: 11 } })
const at = (item: Item) => line(3, when(day(item.at!), is(item.later!, true)), clockTime(item.at!))
const aired = (item: Item) => ({ field: item.at!, before: clock.now })
const episode = (item: Item) => modify(line(10, poster(item.poster!, 36, 4), wide(lines(1, name(item.title!), quiet(item.note!))),
  when(quiet('Aired'), aired(item)), firm(clockTime(item.at!, 12))), padding({ horizontal: 0, vertical: 3 }))

export const scheduleWidget = preview(make('schedule', 'Airing this week', [schedule], {
  '2x2..2x8': week(column(8, brand('calendar_month', count(s('count'))), repeatList(s('items'), { limit: 20, fit: true, gap: 8, item: item => apart(6, wide(name(item.title!, 12)), firm(at(item))) }))),
  '4x2': week(column(8, titled('calendar_month', 'Airing this week', count(s('count'))), repeatList(s('items'), { limit: 4, columns: 4, gap: 8, item: item => lines(4, poster(item.poster!, 73, 7), at(item)) }))),
  '4x3..4x8': week(column(4, titled('calendar_month', 'Airing this week', count(s('count'))), fitList(s('items'), {
    limit: most.schedule, key: item => item.id!, groupBy: item => item.at!, sortBy: item => item.at!,
    heading: date => modify(value(date, { format: 'relativeDay', level: 'tertiary', typography: { family: 'mono', size: 11, transform: 'uppercase' } }), padding({ horizontal: 0, vertical: 3 })),
    row: item => stack({ axis: 'vertical', align: 'stretch' }, episode(item)), remainder: ({ text }) => quiet(joined(' ', text, 'episodes')),
  }))),
}), { at: sample.at, zone: sample.zone, reports: { schedule: sample.schedule } })
