import { clock, concat, defineComplication, fmt, input } from 'haku-sdk/widgets'
import { next as capability } from './capabilities.ts'
import * as sample from './sample.ts'

const next = input('next', capability.name)
const title = next.field('title'), at = next.field('at'), episode = next.field('short')
const some = [{ field: next.field('count'), above: 0 }]
const airs = fmt.when([{ field: at, before: clock.now }], 'Aired', fmt.when([{ field: at, days: 1 }], concat('Today ', fmt.time(at)),
  fmt.when([{ field: at, days: 7 }], concat(fmt.weekday(at), ' ', fmt.time(at)), concat(fmt.day(at), ' ', fmt.month(at)))))

const nextEpisode = defineComplication({
  key: 'satorusaka.anilist.next-reading', release: '1.0.0', title: 'Next episode', shape: 'inline', inputs: [next],
  content: {
    icon: 'live_tv', text: fmt.when(some, title, 'Nothing airing'),
    label: fmt.when(some, concat(episode, ' · ', airs), 'AniList'),
    spoken: fmt.when(some, concat(title, ', ', episode, ', ', airs), 'Nothing airing'), short: 'AniList',
  },
  preview: { at: sample.at, zone: sample.zone, reports: { next: sample.next } },
})

export const complications = [nextEpisode]
