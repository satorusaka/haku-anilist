// What the widgets share: their colours and the small pieces they are made of.
import { clip, fitList, frame, icon, image, joined, layoutPriority, level, mapClamp, modify, padding, paint, rect, scene, sceneSize, stack, text, value, when, widget } from 'haku-sdk/widgets'
import type { WidgetNode, WidgetPredicate, WidgetRef } from 'haku-sdk/widgets'
import { columns, most } from './capabilities.ts'

export type Item = Readonly<Record<string, WidgetRef>>
type Words = string | WidgetRef
type Glyph = Parameters<typeof icon>[0]
type Joined = ReturnType<typeof joined>

const palette = {
  warn: { light: '#b86e00', dark: '#f5b83d' }, rail: { light: '#dbdbd8', dark: '#313236' }, empty: { light: '#c3c4ca', dark: '#3e4048' },
  // On a picture, which is dark in both themes.
  white: { light: '#ffffff', dark: '#ffffff' },
}
export const make = (key: string, title: string, inputs: Parameters<typeof widget>[3], layouts: Parameters<typeof widget>[4], settings: Parameters<typeof widget>[5] = {}) =>
  widget(`satorusaka.anilist.${key}`, '1.0.0', title, inputs, layouts, settings, palette)

export const size = (size: number, weight: 'light' | 'regular' | 'medium' = 'regular') => ({ size, weight, leading: 'normal' as const })
export const is = (field: WidgetRef, equals: string | boolean | number): WidgetPredicate => ({ field, equals })
export const some = (field: WidgetRef): WidgetPredicate => ({ field, above: 0 })

export const row = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'horizontal', align: 'center', gap }, ...nodes)
export const line = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'horizontal', align: 'center', justify: 'start', gap }, ...nodes)
export const apart = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'horizontal', align: 'center', justify: 'between', gap }, ...nodes)
export const lines = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'vertical', align: 'stretch', gap }, ...nodes)
export const column = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'vertical', align: 'stretch', justify: 'start', gap, fill: true }, ...nodes)
export const spread = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'vertical', align: 'stretch', justify: 'between', gap, fill: true }, ...nodes)
export const wide = (node: WidgetNode) => modify(node, frame({ width: 'fill' }))
/** Keeps its width while the words beside it shorten. */
export const firm = (node: WidgetNode) => modify(node, layoutPriority(1))

export const name = (words: Words | Joined, points = 13, most = 1) => text(words as Words, 'body', { size: points, weight: 'medium', lines: most })
export const quiet = (words: Words | Joined, points = 11, ink: 'secondary' | 'tertiary' = 'tertiary') => level(text(words as Words, 'body', { size: points, lines: 1 }), ink)
export const count = (of: WidgetRef, points = 12) => value(of, { digits: 0, typography: { size: points, weight: 'medium' } })
/** Words, then how long ago: "Sam · 20 min". The words are the first to shorten. */
export const since = (words: Words | Joined, at: WidgetRef) => stack({ axis: 'horizontal', align: 'baseline', justify: 'start', gap: 3 },
  quiet(words), quiet('·'), firm(value(at, { format: 'duration', direction: 'since', style: 'largest', level: 'tertiary', typography: { size: 11 } })))
export const clockTime = (at: WidgetRef, points = 11, ink: 'secondary' | 'tertiary' = 'secondary') => value(at, { format: 'time', level: ink, typography: { size: points } })

const top = (glyph: Glyph, words: Words | Joined, end: WidgetNode[]) => apart(8, line(6, level(icon(glyph, undefined, 16), 'secondary'), level(name(words), 'secondary')), ...end)
/** Says whose data it is, and what the tile shows where there is room. */
export const titled = (glyph: Glyph, title: Words, ...end: WidgetNode[]) => top(glyph, typeof title === 'string' ? `AniList · ${title}` : joined(' · ', 'AniList', title), end)
export const brand = (glyph: Glyph, ...end: WidgetNode[]) => top(glyph, 'AniList', end)
/** The same on top of a picture. */
export const caption = (glyph: Glyph, title = 'AniList') => line(5, icon(glyph, undefined, 14), name(title, 12))

const nothing = (glyph: Glyph, words: string) => stack({ axis: 'vertical', align: 'center', justify: 'center', gap: 6, fill: true }, level(icon(glyph, undefined, 28), 'tertiary'), quiet(words, 13, 'secondary'))
/** The tile, or a line in its middle when there is nothing to show. */
export const unless = (glyph: Glyph, words: string, amount: WidgetRef) => (node: WidgetNode) => column(0, when(nothing(glyph, words), is(amount, 0)), when(node, some(amount)))

export const bar = (percent: WidgetRef, height = 3) => modify(scene('fill', [
  rect(0, 0, sceneSize.width, height, 'rail', height / 2), rect(0, 0, mapClamp(percent, 0, 100, 0, sceneSize.width), height, 'accent', height / 2),
], { equivalent: percent, fallback: 'No progress' }), frame({ width: 'fill', height }))

export const poster = (source: WidgetRef, height: number, corner = 6) => modify(image(source, level(icon('movie', undefined, 18), 'tertiary')), frame({ width: Math.round(height * 2 / 3), height }), clip(corner))
export const face = (source: WidgetRef, width: number) => modify(image(source, level(icon('person', undefined, 18), 'tertiary')), frame({ width, height: width }), clip(width / 2))

/** A list whose arrows turn its pages, for rows with buttons. */
export const pages = (source: WidgetRef, limit: number, height: number, item: (item: Item) => WidgetNode) => fitList(source, {
  limit, key: item => item.id!, overflow: 'page', row: one => modify(item(one), frame({ width: 'fill', height })),
})
/** A list that slowly scrolls by itself when it is longer than its tile. */
export const scrolling = (source: WidgetRef, limit: number, air: number, item: (item: Item) => WidgetNode) => fitList(source, {
  limit, overflow: 'scroll', row: one => modify(item(one), padding({ horizontal: 0, vertical: air })),
})

/** One cover with words under it. */
const cover = (height: number, words: (item: Item) => WidgetNode[]) => (item: Item) => lines(4, poster(item.poster!, height, 7), ...words(item))
const four = (...cells: WidgetNode[]) => stack({ axis: 'horizontal', align: 'start', justify: 'between', gap: 6 }, ...cells.map(cell => modify(cell, frame({ width: 61 }))))
/** Rows of four covers, as many as fit. The last row can be short. */
export const covers = (rows: WidgetRef) => fitList(rows, {
  limit: most.covers / columns.length, key: item => item.id!, remainder: false,
  row: item => column(0, modify(four(...columns.map(key => lines(0, when(cover(79, ({ title, line }) => [lines(1, name(title!, 11), quiet(line!))])(
    { poster: item[`${key}.poster`]!, title: item[`${key}.title`]!, line: item[`${key}.line`]! }), { field: item[`${key}.id`]!, present: true })))), padding({ horizontal: 0, vertical: 4 }))),
})
export { cover }
