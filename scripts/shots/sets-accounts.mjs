import { GP } from './steps.mjs'

// The accounts screens rebuilt to the mockup page "10 Accounts" (MWT-redesign.figcraft).

/** Opens an account by the name in the accounts list. */
const toAccount = (name, suffix = '') => `
  ${GP}
  await gp.$router.push('/capital'); await new Promise((done) => setTimeout(done, 700))
  const link = [...document.querySelectorAll('a[href^="/stores/"]')].find((a) => a.textContent.includes('${name}'))
  if (link) await gp.$router.push(link.getAttribute('href') + '${suffix}')
  await new Promise((done) => setTimeout(done, 900)); return true`

export const accounts = [
  { name: 'accounts-list', route: '/capital', steps: [{ wait: 900 }] },
  { name: 'account-card', route: '/capital', steps: [{ eval: toAccount('Тинькофф') }] },
  { name: 'account-settings', route: '/capital', steps: [{ eval: toAccount('Тинькофф', '/settings') }] },
]
accounts.push(
  {
    name: 'account-change',
    route: '/capital',
    steps: [{ eval: toAccount('Тинькофф', '/settings') }, { click: { text: 'Сменить вид или объединить' } }, { wait: 700 }],
  },
  {
    name: 'account-reconcile',
    route: '/capital',
    steps: [
      { eval: toAccount('Тинькофф') },
      { click: { text: 'Сверить' } },
      { wait: 900 },
      { desktop: [{ type: ['#reconcile-amount', '1650'] }] },
      { phone: ['1', '6', '5', '0'].map((digit) => ({ click: `[data-pad-key="${digit}"]` })) },
      { wait: 400 },
    ],
  },
)
