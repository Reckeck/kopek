// The simple level with the modules off (spec app-levels, acceptance 6): the key pages measured the way the sweeps
// measure them, so a hidden row leaves no gap and the layout does not jump at either level.
import { measureView, open } from './scenario.mjs'

export const SIMPLE_VIEWS = ['/', '/money', '/money/operations', '/settings']

const AREAS = {
  simple: { ui_level: 'simple', business_module_off: true, property_module_off: true },
  advanced: { ui_level: 'advanced', business_module_off: false, property_module_off: false },
}

async function setAreas(page, name) {
  await page.eval(`
    const gp = document.querySelector('#app').__vue_app__.config.globalProperties
    await gp.$pinia._s.get('settings').updateVault(${JSON.stringify(AREAS[name])})
    return true`)
}

/** Problems of the key pages at the simple level; the vault goes back to advanced afterwards. */
export async function simpleLevelViews(page, touch) {
  const problems = []
  await setAreas(page, 'simple')
  try {
    for (const view of SIMPLE_VIEWS) {
      await open(page, view)
      for (const item of await measureView(page, touch)) problems.push(`simple level ${view}: ${item}`)
    }
  } finally {
    await setAreas(page, 'advanced')
  }
  return problems
}
