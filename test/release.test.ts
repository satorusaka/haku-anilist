import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

// `haku verify` checks that the release matches the source and that Haku accepts it. These are the promises to the Owner.
const { widgets, complications, connection, runtime } = JSON.parse(await readFile(new URL('../haku-extension.json', import.meta.url), 'utf8'))

test('the release has twelve widgets, and only a username is needed', () => {
  assert.equal(widgets.length, 12)
  assert.deepEqual(connection.settings.map(({ key, secret = false, required = true }: { key: string; secret?: boolean; required?: boolean }) => [key, secret, required]), [['username', false, true], ['token', true, false]])
})

test('the module reaches only AniList, and only its API gets the token', () => {
  assert.deepEqual(runtime.network.map(({ host }: { host: string }) => host), ['graphql.anilist.co', 's4.anilist.co'])
  assert.deepEqual(runtime.local ?? [], [])
  assert.deepEqual(runtime.sendTo, { token: ['graphql.anilist.co'] })
})

test('only Keep watching and Pick for tonight have buttons, and those that change a list are off until the Owner turns them on', async () => {
  for (const { path } of widgets) {
    const release = await readFile(new URL(`../${path}`, import.meta.url), 'utf8')
    const buttons = /\.(progress|pick)\./.test(path)
    assert.equal(release.includes('"action"'), buttons, path)
    if (buttons) assert.equal(JSON.parse(release).settings.control.default, false)
  }
})

test('the release has one reading for full pages', () => {
  assert.deepEqual(complications.map(({ path }: { path: string }) => path).sort(), ['next'].map(name => `release/satorusaka.anilist.${name}-reading.complication.json`))
})
