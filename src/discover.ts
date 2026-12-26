// Titles from all of AniList, what comes out later, and whose birthday it is.
import { artwork, choiceSetting, input, preview, presets, repeatList, stack } from 'haku-sdk/widgets'
import { birthdays as birthdaysCapability, most, shelf as shelfCapability, soon as soonCapability } from './capabilities.ts'
import { brand, caption, column, count, cover, covers, face, firm, line, lines, make, name, poster, quiet, scrolling, some, spread, titled, unless, wide } from './parts.ts'
import type { Item } from './parts.ts'
import * as sample from './sample.ts'

const shelves = [
  { value: 'trending', label: 'Trending' }, { value: 'season', label: 'This season' }, { value: 'upcoming', label: 'Next season' }, { value: 'top', label: 'Top rated' },
  { value: 'manga', label: 'Popular manga' }, { value: 'favourites', label: 'My favourites' },
]
const shelf = input('shelf', shelfCapability.name, { settings: ['shelf'] }), s = shelf.field
const stocked = unless('trending_up', 'Nothing here', s('count')), header = titled('trending_up', s('label'))

export const shelfWidget = preview(presets(make('shelf', 'Discover', [shelf], {
  '2x2': artwork(stocked(spread(4, caption('trending_up'), lines(1, name(s('title'), 15), quiet(s('detail'), 11, 'secondary')))), { image: s('still'), fill: 'image', when: [some(s('count'))] }),
  '4x2': stocked(column(8, header, repeatList(s('items'), { limit: 4, columns: 4, gap: 8, item: cover(73, item => [quiet(item.line!, 11, 'secondary')]) }))),
  '4x4..4x8': stocked(column(8, header, covers(s('rows')))),
}, { shelf: choiceSetting('Show', 'trending', shelves) }), shelves.slice(1).map(({ value, label }) => ({ key: value, title: label, settings: { shelf: value } }))),
{ at: sample.at, zone: sample.zone, reports: { shelf: sample.shelf } })

const soon = input('soon', soonCapability.name), c = soon.field
const announced = unless('upcoming', 'Nothing announced', c('count'))
const left = (item: Item, points: number) => firm(stack({ axis: 'vertical', align: 'end', gap: 0 }, name(item.amount!, points), quiet(item.unit!, 10)))
const title = (height: number) => (item: Item) => line(12, poster(item.poster!, height, 5), wide(lines(2, name(item.title!), quiet(item.detail!))), left(item, 17))

export const soonWidget = preview(make('soon', 'Coming soon', [soon], {
  '2x2': announced(spread(6, brand('upcoming'), repeatList(c('items'), { limit: 1, item: item => lines(8, line(10, poster(item.poster!, 60, 5), wide(lines(0, name(item.amount!, 26), quiet(item.unit!, 12, 'secondary')))), name(item.title!)) }))),
  '2x3..2x8': announced(column(6, brand('upcoming', count(c('count'))), scrolling(c('items'), most.soon, 4, item => line(8, poster(item.poster!, 42, 4), wide(lines(1, name(item.title!, 12), line(3, name(item.amount!, 12), quiet(item.unit!)))))))),
  '4x2': announced(column(4, titled('upcoming', 'Coming soon', count(c('count'))), scrolling(c('items'), most.soon, 3, title(42)))),
  '4x3..4x8': announced(column(6, titled('upcoming', 'Coming soon', count(c('count'))), scrolling(c('items'), most.soon, 5, title(51)))),
}), { at: sample.at, zone: sample.zone, reports: { soon: sample.soon } })

const birthdays = input('birthdays', birthdaysCapability.name), b = birthdays.field
const party = unless('cake', 'No birthdays today', b('count'))

export const birthdaysWidget = preview(make('birthdays', 'Birthdays today', [birthdays], {
  '2x2': artwork(party(spread(4, caption('cake'), lines(1, name(b('name'), 15), quiet(b('from'), 11, 'secondary')))), { image: b('face'), fill: 'image', when: [some(b('count'))] }),
  '4x2': party(column(12, titled('cake', 'Birthdays today', count(b('count'))), repeatList(b('items'), { limit: 4, columns: 4, gap: 8, item: item => stack({ axis: 'vertical', align: 'center', gap: 5 }, face(item.face!, 58), name(item.short!, 11)) }))),
  '4x3..4x8': party(column(6, titled('cake', 'Birthdays today', count(b('count'))), scrolling(b('items'), most.birthdays, 4, item => line(12, face(item.face!, 40), wide(lines(1, name(item.name!), quiet(item.from!))))))),
}), { at: sample.at, zone: sample.zone, reports: { birthdays: sample.birthdays } })
