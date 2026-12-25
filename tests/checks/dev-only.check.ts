// Developer tools stay out of a release (spec kopek.vault-browser, D1): the vault browser's page is reached only through
// `dev.routes.ts`, that file only behind `__DEV_TOOLS__` (a build-time literal), its commands are named nowhere else in
// the frontend, the page never asks for the whole decrypted document, and every backend handler sits under
// `#[cfg(debug_assertions)]`. Static: reads the sources, runs nothing. The built bundle itself is checked by
// `vite build` + a search for `vault-browser` / `dev_vault_` in `dist` (CI).
import { readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import { describe, expect, it } from 'vitest'

import { expectNone, ROOT } from './lib/report'
import { walk } from './lib/walk'

const SRC = join(ROOT, 'src')
const PAGE = 'src/pages/vault-browser/'
const ROUTES = 'src/app/providers/router/dev.routes.ts'
const ROUTER = 'src/app/providers/router/index.ts'
const MOCK = 'src/shared/api/mock/'
const DEV_CARD = 'src/pages/settings/ui/parts/DevToolsCard.vue'
const COMMANDS = ['dev_vault_overview', 'dev_vault_records', 'dev_vault_record']

const sources = [...walk(SRC, '.vue'), ...walk(SRC, '.ts')]
  .map((file) => ({ file: relative(ROOT, file), text: readFileSync(file, 'utf8') }))
  .filter(({ file }) => !file.endsWith('.gen.d.ts'))
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8')

describe('check-dev-only', () => {
  it('the gate is the build-time literal', () => {
    expect(read('vite.config.ts')).toMatch(/__DEV_TOOLS__: JSON\.stringify\(mode !== 'production'\),/)
  })

  it('only dev.routes.ts imports the vault browser page', () => {
    const errors = sources
      .filter(({ file, text }) => !file.startsWith(PAGE) && file !== ROUTES && /pages\/vault-browser/.test(text))
      .map(({ file }) => `${file}: imports pages/vault-browser; only ${ROUTES} may`)
    expectNone(errors)
  })

  it('only the router imports dev.routes.ts, and uses it behind __DEV_TOOLS__', () => {
    const errors = sources
      .filter(({ file, text }) => file !== ROUTER && /dev\.routes/.test(text))
      .map(({ file }) => `${file}: imports dev.routes; only ${ROUTER} may`)
    const router = read(ROUTER)
    const uses = [...router.matchAll(/devRoutes/g)].length
    const guarded = [...router.matchAll(/__DEV_TOOLS__ \? devRoutes : \[\]/g)].length
    // One import, and every other mention inside the guard.
    if (uses !== guarded + 1 || guarded === 0)
      errors.push(`${ROUTER}: devRoutes is used outside \`__DEV_TOOLS__ ? devRoutes : []\``)
    expectNone(errors)
  })

  it('the route name and the commands are named nowhere else', () => {
    const errors: string[] = []
    for (const { file, text } of sources) {
      if (file.startsWith(PAGE) || file.endsWith('.test.ts')) continue
      if (/dev_vault_/.test(text) && !file.startsWith(MOCK)) errors.push(`${file}: names a dev_vault_* command`)
      const named = /'vault-browser'/.test(text)
      // The tour table names it as a string, behind the gate; the Settings card is a chunk of its own, loaded behind the gate.
      const allowed = [ROUTES, 'src/shared/lib/tour/tours.ts', DEV_CARD].includes(file)
      if (named && !allowed) errors.push(`${file}: links to vault-browser; only ${DEV_CARD} may`)
      if (
        /DevToolsCard\.vue/.test(text) &&
        !/__DEV_TOOLS__ \? defineAsyncComponent\(\(\) => import\('[^']*DevToolsCard\.vue'\)\) : null/.test(text)
      ) {
        errors.push(`${file}: loads DevToolsCard.vue outside \`__DEV_TOOLS__ ? defineAsyncComponent(…) : null\``)
      }
    }
    expectNone(errors)
  })

  it('the page calls only its three masked read commands', () => {
    const errors: string[] = []
    for (const { file, text } of sources) {
      if (!file.startsWith(PAGE) || file.endsWith('.test.ts')) continue
      for (const match of text.matchAll(/call(?:<[^>]*>)?\(\s*'([a-z_]+)'/g)) {
        if (!COMMANDS.includes(match[1]))
          errors.push(`${file}: calls \`${match[1]}\`; the browser reads only ${COMMANDS.join(', ')}`)
      }
      if (/dev_dump_vault|dev_export_vault|dev_apply_vault_json/.test(text)) {
        errors.push(`${file}: names a whole-document command; the browser never holds the unmasked document`)
      }
    }
    expectNone(errors)
  })

  it('every backend handler and the module behind them are debug-only', () => {
    const errors: string[] = []
    const handlers = read('crates/app/src/commands/dev_vault.rs')
    const defined = [...handlers.matchAll(/((?:#\[[^\n]*\]\n)*)pub async fn (\w+)/g)]
    for (const [, attributes, name] of defined) {
      if (!attributes.includes('#[cfg(debug_assertions)]'))
        errors.push(`dev_vault.rs: \`${name}\` has no #[cfg(debug_assertions)]`)
    }
    expect(defined.map((match) => match[2]).sort()).toEqual([...COMMANDS].sort())
    const list = handlers.match(/ipc_commands!\(dev_vault_commands[^\n]*: \[([^\n]*)\]\);/)?.[1] ?? ''
    for (const item of list.split(',').map((part) => part.trim())) {
      if (!item.startsWith('#[cfg(debug_assertions)] dev_vault_'))
        errors.push(`dev_vault.rs: list entry \`${item}\` is not gated`)
    }
    if (!/#\[cfg\(debug_assertions\)\]\npub mod vault_browser;/.test(read('crates/usecases/src/service/mod.rs'))) {
      errors.push('crates/usecases/src/service/mod.rs: `vault_browser` is not under #[cfg(debug_assertions)]')
    }
    expectNone(errors)
  })
})
