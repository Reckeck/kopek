import { expect, test } from '../harness/app'

// The shell after unlock: the quick add, the settings and the command palette are there.
test('unlock, home shows the shell', async ({ app }) => {
  await app.unlock()
  await app.at('/')
  for (const anchor of ['quick-add', 'open-settings', 'command-palette'])
    expect(await app.exists(`[data-tour="${anchor}"]`), anchor).toBe(true)
})
