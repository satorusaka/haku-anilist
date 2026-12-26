// The person's own lists: what they are in the middle of, what to start tonight, and any list they choose.
import { artwork, bleed, button, choiceSetting, fitList, frame, icon, image, input, level, listSetting, modify, pager, paint, presets, preview, repeatList, setting, stack, text, textSetting, toggleSetting, when } from 'haku-sdk/widgets'
import type { WidgetNode, WidgetRef } from 'haku-sdk/widgets'
import { most, pick as pickCapability, progress as progressCapability, titles as titlesCapability } from './capabilities.ts'
import { airingStates, formats, genres, listStatuses, types } from './choices.ts'
import { apart, bar, brand, caption, column, count, cover, covers, firm, is, line, lines, make, name, pages, poster, quiet, row, scrolling, some, spread, titled, unless, wide } from './parts.ts'
import type { Item } from './parts.ts'
import * as sample from './sample.ts'

const progressSettings = {
  type: choiceSetting('Show', 'anime', [...types]),
  sort: choiceSetting('Sort by', 'usual', [{ value: 'usual', label: 'Ready first' }, { value: 'behind', label: 'Most behind' }, { value: 'left', label: 'Fewest left' }, { value: 'title', label: 'Title' }]),
  hide: toggleSetting('Hide caught up', false),
  control: toggleSetting('Allow changes', false),
}
const progress = input('progress', progressCapability.name, { settings: ['type', 'sort', 'hide'] }), p = progress.field
const manga = is(setting(progressSettings, 'type'), 'manga'), anime = is(setting(progressSettings, 'type'), 'anime')
const going = unless('done_all', 'All caught up', p('count'))
/** Names the episode it marks, and is only there when there is one. */
const watched = (item: Item, shape: 'pill' | 'wide') => when(button(undefined, progress.action('watched'), {
  label: 'Mark as watched', args: { mark: item.mark! }, shape, size: 'small', style: () => line(4, icon('check', undefined, 14), text(item.next!, 'body', { size: 12, weight: 'medium', lines: 1 })),
}), is(setting(progressSettings, 'control'), true), is(item.ready!, true))
const note = (item: Item) => row(0, when(paint(text(item.note!, 'body', { size: 11, lines: 1 }), 'accent'), is(item.ready!, true)), when(quiet(item.note!), is(item.ready!, false)))
const watching = (height: number, tall: boolean) => (item: Item) => line(12, poster(item.poster!, height, tall ? 6 : 4), wide(lines(3, name(item.title!, tall ? 14 : 13), line(0, note(item)), ...tall ? [bar(item.percent!)] : [])), firm(watched(item, 'pill')))
const narrow = (item: Item) => line(10, poster(item.poster!, 54, 5), wide(lines(4, name(item.title!, 12), line(0, note(item)), row(0, watched(item, 'wide')))))
const single = (item: Item) => lines(8, line(10, poster(item.poster!, 45, 5), wide(lines(2, name(item.title!), level(text(item.note!, 'body', { size: 11, lines: 2 }), 'secondary')))), row(0, watched(item, 'wide')))
const kind = (...end: WidgetNode[]) => apart(8, line(0, when(titled('play_circle', 'Watching'), anime), when(titled('menu_book', 'Reading'), manga)), ...end)
const mark = line(0, when(brand('play_circle'), anime), when(brand('menu_book'), manga))
const arrows = pager({ count: false })

export const progressWidget = preview(presets(make('progress', 'Keep watching', [progress], {
  '2x2': going(spread(6, mark, pages(p('items'), 1, 86, single))),
  '2x3..2x8': going(column(6, mark, pages(p('items'), most.progress, 64, narrow), arrows)),
  '4x2': going(column(4, kind(arrows), pages(p('items'), most.progress, 36, watching(36, false)))),
  '4x3..4x8': going(column(8, kind(arrows), pages(p('items'), most.progress, 46, watching(45, true)))),
}, progressSettings), [{ key: 'reading', title: 'Keep reading', settings: { type: 'manga' } }]), { at: sample.at, zone: sample.zone, reports: { progress: sample.progress }, settings: { control: true } })

const pickSettings = {
  type: choiceSetting('Show', 'anime', [...types]),
  kind: choiceSetting('Length', 'any', [{ value: 'any', label: 'Any' }, { value: 'movie', label: 'Movies' }, { value: 'series', label: 'Series' }]),
  control: toggleSetting('Allow changes', false),
}
const pick = input('pick', pickCapability.name, { settings: ['type', 'kind'] }), k = pick.field
const planned = unless('bookmark', 'Nothing planned', k('count')), found = some(k('count'))
const another = (shape: 'round' | 'pill') => button(undefined, pick.action('again'), { label: 'Another', icon: 'shuffle', shape, size: 'small', ...shape === 'round' ? { show: 'icon' as const } : {} })
const start = (item: Item) => when(button(undefined, pick.action('start'), { label: 'Start', args: { id: item.id! }, shape: 'pill', size: 'small', look: 'accent', style: () => line(4, icon('play_arrow', undefined, 14), text('Start', 'body', { size: 12, weight: 'medium', lines: 1 })) }),
  is(setting(pickSettings, 'control'), true), is(item.ready!, true))
/** A cover as high as the tile, flush with its left side. */
const sleeve = (source: WidgetRef) => modify(image(source, level(icon('movie', undefined, 22), 'tertiary')), frame({ width: 92, height: 'fill' }), bleed('leading'), bleed('vertical'))
const choices = (item: Item) => line(10, start(item), another('pill'))
/** The words and buttons, as a list of one. A list's row is only as high as it is told, so `height` is what places them in the tile. */
const only = (height: number, body: (item: Item) => WidgetNode) => fitList(k('items'), { limit: 1, key: item => item.id!, overflow: 'page', row: item => modify(body(item), frame({ width: 'fill', height })) })
const tonight = quiet('AniList · Tonight', 12, 'secondary')

export const pickWidget = preview(make('pick', 'Pick for tonight', [pick], {
  '2x2': artwork(planned(spread(4, apart(6, caption('casino'), another('round')), lines(1, name(k('title'), 15), quiet(k('detail'), 11, 'secondary')))), { image: k('still'), fill: 'image', when: [found] }),
  // The cover reaches the tile's edges, which a list's rows can't, so it is drawn beside the list.
  '4x2': planned(stack({ axis: 'horizontal', align: 'stretch', gap: 14, fill: true }, sleeve(k('poster')), wide(only(108, item =>
    stack({ axis: 'vertical', align: 'stretch', justify: 'center', gap: 12, fill: true }, lines(3, tonight, name(k('title'), 17, 2), quiet(k('detail'))), choices(item)))))),
  '4x4': planned(only(262, item => spread(10, line(14, poster(k('poster'), 162, 8), wide(lines(4, tonight, name(k('title'), 20, 3), quiet(k('detail'), 12),
    when(line(4, paint(icon('star', undefined, 14), 'warn'), quiet(k('score'), 12, 'secondary')), { field: k('score'), equals: '', not: true })))),
    level(text(k('about'), 'body', { size: 12, lines: 4 }), 'secondary'), choices(item)))),
}, pickSettings), { at: sample.at, zone: sample.zone, reports: { pick: sample.pick }, settings: { control: true } })

const every = <T extends readonly { value: string }[]>(options: T) => options.map(({ value }) => value)
const titlesSettings = {
  type: choiceSetting('Show', 'anime', [...types]),
  lists: listSetting('Lists', listStatuses, { max: listStatuses.length, initial: ['current'], cards: ['Shown', 'Not shown'] }),
  custom: textSetting('Your own lists', '', { maxLength: 200 }),
  sort: choiceSetting('Sort by', 'updated', [
    { value: 'updated', label: 'Last updated' }, { value: 'title', label: 'Title' }, { value: 'score', label: 'Score' }, { value: 'progress', label: 'Progress' }, { value: 'added', label: 'Date added' },
    { value: 'started', label: 'Date started' }, { value: 'finished', label: 'Date finished' }, { value: 'popularity', label: 'Popularity' }, { value: 'airing', label: 'Next episode' },
  ]),
  reverse: toggleSetting('Reverse the order', false),
  formats: listSetting('Formats', formats, { max: formats.length, initial: every(formats), cards: ['Shown', 'Not shown'] }),
  airing: listSetting('Status', airingStates, { max: airingStates.length, initial: every(airingStates), cards: ['Shown', 'Not shown'] }),
  genres: listSetting('Genres', genres.map(value => ({ value, label: value })), { max: genres.length, initial: [], cards: ['Only these', 'All'] }),
  view: choiceSetting('Layout', 'rows', [{ value: 'rows', label: 'Rows' }, { value: 'covers', label: 'Covers' }]),
}
const titles = input('titles', titlesCapability.name, { settings: ['type', 'lists', 'custom', 'sort', 'reverse', 'formats', 'airing', 'genres'] }), t = titles.field
const listed = unless('list', 'Nothing in this list', t('count'))
const inRows = is(setting(titlesSettings, 'view'), 'rows'), asCovers = is(setting(titlesSettings, 'view'), 'covers')
const header = titled('list', t('label'), count(t('count')))
const score = (item: Item) => when(firm(line(2, paint(icon('star', undefined, 13), 'warn'), quiet(item.score!, 12, 'secondary'))), { field: item.score!, equals: '', not: true })
const entry = (height: number) => (item: Item) => line(12, poster(item.poster!, height, 5), wide(lines(2, name(item.title!), quiet(item.detail!))), firm(line(10, quiet(item.progress!, 12, 'secondary'), score(item))))

export const titlesWidget = preview(make('titles', 'My list', [titles], {
  '2x2..2x8': listed(column(6, brand('list', count(t('count'))), scrolling(t('items'), most.list, 3, item => line(8, poster(item.poster!, 36, 4), wide(lines(1, name(item.title!, 12), quiet(item.progress!))))))),
  '4x2': listed(column(4, header, when(scrolling(t('items'), most.list, 3, entry(42)), inRows), when(repeatList(t('items'), { limit: 4, columns: 4, gap: 8, item: cover(73, item => [quiet(item.progress!, 11, 'secondary')]) }), asCovers))),
  '4x3': listed(column(6, header, scrolling(t('items'), most.list, 4, entry(48)))),
  '4x4..4x8': listed(column(6, header, when(scrolling(t('items'), most.list, 4, entry(48)), inRows), when(covers(t('rows')), asCovers))),
}, titlesSettings), { at: sample.at, zone: sample.zone, reports: { titles: sample.titles } })
