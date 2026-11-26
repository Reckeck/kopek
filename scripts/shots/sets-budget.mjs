/** The Budget screens rebuilt to page «07 Budget» of the redesign mockup. `mise run shots -- budget`. */

/**
 * The year mock has no limits: one per busiest spending category, sized so the rows show what the board draws
 * (under, near the warning, over, well under). Calls straight through `call` leave the queries stale, so they are refreshed.
 */
const SEED_LIMITS = `
  if (window.__budgetSeeded) return true
  const { call } = await import('/src/shared/api/ipc.ts')
  const statuses = await call('get_budget_status')
  if (!statuses.length) {
    const categories = (await call('list_categories')).filter((category) => (category.group === 'daily' || category.group === 'fixed') && !category.archived)
    for (const category of categories) {
      const budget = { active: true, target: { category: category.key }, period: 'month', limit: '1000000', currency: 'usd', warn: true }
      await call('create_budget', { input: budget })
    }
    const spent = (await call('get_budget_status')).sort((left, right) => Number(right.spent) - Number(left.spent))
    const share = [1.37, 1.12, 0.82, 2.2, 2.3, 2.9]
    for (const [index, status] of spent.entries()) {
      if (index >= share.length || Number(status.spent) <= 0) {
        await call('delete_budget', { id: status.budget.id })
        continue
      }
      const limit = String(Math.round((Number(status.spent) * share[index]) / 10) * 10)
      const { id, ...budget } = status.budget
      await call('update_budget', { input: { id, budget: { ...budget, limit } } })
    }
  }
  window.__budgetSeeded = true
  const provides = document.querySelector('#app').__vue_app__._context.provides
  for (const key of [...Object.getOwnPropertySymbols(provides), ...Object.keys(provides)]) {
    if (typeof provides[key]?.invalidateQueries === 'function') await provides[key].invalidateQueries()
  }
  return true`

export const budget = [
  { name: 'month', route: '/money/month', steps: [{ eval: SEED_LIMITS }, { wait: 900 }] },
  { name: 'overview', route: '/money', steps: [{ eval: SEED_LIMITS }, { wait: 900 }] },
  { name: 'plan', route: '/money/plan', steps: [{ eval: SEED_LIMITS }, { wait: 900 }] },
  { name: 'empty', route: '/money/month', steps: [{ wait: 900 }], scenarios: ['empty'] },
]
