import { defineExtension } from 'haku-sdk/extension'
import { nextWidget, scheduleWidget } from './src/airing.ts'
import * as capabilities from './src/capabilities.ts'
import { complications } from './src/complications.ts'
import { birthdaysWidget, shelfWidget, soonWidget } from './src/discover.ts'
import { pickWidget, progressWidget, titlesWidget } from './src/lists.ts'
import { activityWidget, friendsWidget, statsWidget, updatesWidget } from './src/profile.ts'

const { most: _most, columns: _columns, ...reports } = capabilities

export default defineExtension({
  id: 'satorusaka.anilist',
  title: 'AniList (unofficial)',
  description: 'What airs next, what to watch tonight, and your anime and manga lists.',
  icon: 'live_tv',
  iconFile: 'icon.png',
  repository: 'satorusaka/haku-anilist',
  version: '1.1.0',
  haku: '0.3.0',
  widgets: [nextWidget, scheduleWidget, progressWidget, titlesWidget, pickWidget, shelfWidget, soonWidget, statsWidget, activityWidget, friendsWidget, updatesWidget, birthdaysWidget],
  complications,
  capabilities: Object.values(reports),
  settings: [
    { key: 'username', label: 'AniList username', maxLength: 40 },
    { key: 'token', label: 'Access token', secret: true, required: false, maxLength: 4096, help: 'For private lists, Friends, Updates and the buttons. It lasts a year.' },
  ],
  apiKey: { setting: 'token', create: { url: 'https://anilist.co/api/v2/oauth/authorize?client_id=61704&response_type=token' } },
  runtime: {
    module: 'src/module.ts',
    refreshSeconds: 60,
    actions: true,
    calendar: true,
    photos: { picks: ['watching', 'planning', 'favourites'] },
    network: [
      { host: 'graphql.anilist.co', purpose: 'Reads your lists, and changes them when you tap a button' },
      { host: 's4.anilist.co', purpose: 'Covers, banners and faces' },
    ],
    sendTo: { token: ['graphql.anilist.co'] },
  },
})
