// What check-layout opens (docs/ui-overlays.md §3, §6). One entry per layer:
//   id      — the layer's `data-overlay` (and its name in the doc)
//   route   — where it opens; {goal}, {automation}, {store:<kind>} are filled from the mock
//   open    — steps: { click | context | hover: selector, text? } | { key: 'Ctrl+K' } | { query } | { eval } (+ wait ms)
//   phoneOpen — other steps at 390 (the header button is hidden there)
//   layer   — selector of the open layer
//   fresh   — arrive from another page first: the layer opens when its page mounts (?edit=, a tour)
//   locked  — on the lock screen (/unlock): the vault is locked for these and opened again after them
//   phone   — true: also at 390; 'only': only at 390
//   cleanup — code that undoes what the steps set (a store flag)
//   keys    — query keys that must be gone once it is closed
//   centred — a centred dialog: its centre must not move while it opens
//   steady  — its box must not change at all from the first frame it shows (a form that reads its data as it opens)
//   focus / touch / modalShift — false/false/true to switch a check off for a layer that is not modal, small, or locks scrolling
const overlay = (id) => `[data-overlay="${id}"]`

/** A «⋯» button of an action menu, and an item of the menu it opens (a menu on a desktop, a sheet on a phone). */
const MENU_ITEM = '[role="menuitem"], [data-action-sheet] button'

/** Sets a field of a pinia store. */
const PINIA = (name, assign) => `const store = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('${name}'); store.${assign}; return true`
const flag = (module, code) => `const mod = await import('${module}'); ${code}; return true`

/**
 * A second device in the sync status, set in the query cache only (the mock backend keeps no pairing behind it,
 * so the sync views that follow see the vault as it was). `phase`: 'pairing' (the code) or 'awaiting_confirm' (the plan).
 */
const SYNC_SESSION = (phase) => `
  const provides = document.querySelector('#app').__vue_app__._context.provides
  const client = Reflect.ownKeys(provides).map((key) => provides[key]).find((value) => typeof value?.setQueryData === 'function')
  const { call } = await import('/src/shared/api/ipc.ts')
  const status = await call('sync_status')
  const summary = {
    total: 3,
    collections: [{ collection: 'transactions', added: 2, updated: 1, deleted: 0, items: [{ kind: 'added', label: 'A' }, { kind: 'added', label: 'B' }, { kind: 'updated', label: 'C' }] }],
    overwritten: [{ collection: 'stores', label: 'Cash', field: 'name', before: 'Wallet', after: 'Cash' }],
  }
  const session = {
    session_id: 'check-layout', device_id: 'check-layout-phone', name: 'Pixel 8', phase: '${phase}', unreliable: false, clock_offset_ms: 0,
    progress: null, focused: false, pairing_code: '${phase}' === 'pairing' ? '482913' : null,
    pairing_expires_ms: '${phase}' === 'pairing' ? Date.now() + 120000 : null,
    plan: '${phase}' === 'awaiting_confirm' ? { reason: 'paired', summary } : null,
  }
  client.setQueryData(['sync-status'], { ...status, enabled: true, role: 'main', sessions: [session] })
  return true`
/** A bonus account made in the mock, and its page opened (the mock vault has none). */
const LOYALTY_ACCOUNT = `
  const { call } = await import('/src/shared/api/ipc.ts')
  const tag = Date.now().toString(36).toUpperCase()
  const info = { points_symbol: 'L' + tag, point_value: '1', currency: 'rub', expires_at: null, expiring_points: null, login: null, source_store_ids: [], unit: 'points' }
  const store = await call('create_loyalty_program', { input: { name: 'Layout programme ' + tag, color: '#db2777', contact_id: null, info } })
  document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/stores/' + store.id)
  return true`
const SYNC_RESET = `
  const provides = document.querySelector('#app').__vue_app__._context.provides
  const client = Reflect.ownKeys(provides).map((key) => provides[key]).find((value) => typeof value?.setQueryData === 'function')
  await client.invalidateQueries({ queryKey: ['sync-status'] })
  return true`

export const OVERLAYS = [
  // 3.1 Shell: what is left while the screens are rebuilt (T72). Every screen's own layers come back with its W4 task.
  { id: 'palette', route: '/', phone: true, open: [{ key: 'Ctrl+K' }], layer: '[data-command-palette][data-open="true"]' },
  { id: 'tools', route: '/', phone: true, open: [{ eval: flag('/src/shared/lib/tools.ts', 'mod.openTools()') }], layer: overlay('tools') },
  { id: 'calculator', route: '/', phone: true, open: [{ eval: flag('/src/shared/lib/tools.ts', 'mod.openCalculator()'), wait: 900 }], layer: overlay('calculator') },
  { id: 'rates', route: '/', phone: true, open: [{ eval: flag('/src/shared/lib/tools.ts', 'mod.openRates()'), wait: 600 }], layer: overlay('rates') },
  { id: 'converter', route: '/', phone: true, open: [{ eval: flag('/src/shared/lib/converter.ts', 'mod.openConverter()') }], layer: overlay('converter') },
  {
    id: 'enrichment-consent', route: '/', phone: true,
    open: [{ eval: PINIA("settings", "enrichmentConsentOpen = true") }],
    layer: overlay('enrichment-consent'),
  },
  { id: 'profile-menu', route: '/', phone: true, open: [{ click: '[data-profile-trigger]' }], layer: overlay('profile-menu') },
  // A goal is a screen of its own (boards 529264, 995356): its delete question, top-up and editor open over it.
  { id: 'goal-delete', route: '/money/goal/{goal}', phone: true, open: [{ click: '[data-goal-delete]' }], layer: overlay('goal-delete') },
  { id: 'goal-top-up', route: '/money/goal/{goal}', phone: true, open: [{ click: '[data-goal-top-up]' }], layer: overlay('goal-top-up') },
  { id: 'goal-edit', route: '/money/goal/{goal}', phone: true, open: [{ click: '[data-goal-edit]' }], layer: overlay('goal') },
  { id: 'entity-card', route: '/', phone: true, open: [{ query: { open: 'category:taxi' } }], layer: overlay('entity-card'), keys: ['open'] },
  // The operation card: a sheet on a phone; on a wide window the Operations list draws it inline (board 438825).
  { id: 'tx-card', route: '/transactions', phone: 'only', open: [{ click: '[data-tx-open]' }], layer: overlay('tx-card'), keys: ['open'] },
  {
    id: 'sandbox-reset', route: '/', phone: true,
    open: [{ eval: PINIA('vault', 'status = { ...store.status, sandbox: true }') }, { click: '[data-sandbox-reset]' }],
    layer: overlay('sandbox-reset'), cleanup: PINIA('vault', 'status = { ...store.status, sandbox: false }'),
  },
  // A shared event: «Изменить» by the shares opens the people and totals; dropping a person asks first.
  { id: 'event-people', route: '/money/together/{event:seed}?tab=balances', phone: true, open: [{ click: '[data-event-people-open]' }], layer: overlay('event-people') },
  {
    id: 'event-person-remove', route: '/money/together/{event:seed}?tab=balances', phone: true,
    open: [{ click: '[data-event-people-open]', wait: 400 }, { click: '[data-event-person="anya"] button' }],
    layer: overlay('event-person-remove'),
  },
  // 3.2 Unlock screen (T41). vault-receive and app-settings-unlock return with T42.
  { id: 'vault-create', route: '/unlock', locked: true, phone: true, open: [{ click: '[data-unlock-other]', wait: 400 }, { click: '[data-unlock-sheet-create]' }], layer: overlay('vault-create') },
  { id: 'vault-unlock', route: '/unlock', locked: true, phone: true, open: [{ click: '[data-unlock-other]', wait: 400 }, { click: '[data-recents-other]' }], layer: overlay('vault-unlock') },
  // Money: the one Budget page (Q36) and the calculator
  { id: 'budget-limits', route: '/money', phone: true, open: [{ query: { new: 'limit', category: 'groceries' } }], layer: overlay('budget-limits'), keys: ['new'] },
  { id: 'budget-plan', route: '/money', phone: true, open: [{ query: { sheet: 'plan' } }], layer: overlay('budget-plan'), keys: ['sheet'] },
  { id: 'budget-goals', route: '/money', phone: true, open: [{ query: { sheet: 'goals' } }], layer: overlay('budget-goals'), keys: ['sheet'] },
  { id: 'goal', route: '/money', phone: true, open: [{ query: { sheet: 'goals' } }, { click: '[data-goal-sheet-new]' }], layer: overlay('goal'), keys: ['sheet'] },
  // An account's settings sit on its page (Q68): «Сменить вид или объединить» of «Опасная зона» opens its dialog.
  { id: 'account-change', route: '/stores/{store:bank}', phone: true, open: [{ click: '[data-account-change]' }], layer: overlay('account-change') },
  // The small features restored after T72: the account's basket editor and loyalty programme, a contact's sheet (with «В архив»),
  // the external copy and the quick-add key of Settings (a desktop only: a phone has no global key).
  { id: 'asset-class', route: '/stores/{store:bank}', phone: true, open: [{ click: '[data-asset-class-edit]' }], layer: overlay('asset-class') },
  {
    id: 'loyalty-edit', route: '/', phone: true,
    open: [{ eval: LOYALTY_ACCOUNT, wait: 900 }, { click: '[data-tour="account-settings-loyalty"] button' }],
    layer: overlay('loyalty-edit'),
  },
  { id: 'contact-editor', route: '/contacts/mock-contact-sergey', phone: true, open: [{ click: '[data-contact-requisites-card] button', text: 'Изменить' }], layer: overlay('contact-editor') },
  { id: 'settings-external-copy', route: '/settings?section=backups', phone: true, open: [{ click: '[data-tour="settings-external-copy"]' }], layer: overlay('settings-external-copy'), keys: [] },
  { id: 'settings-theme', route: '/settings?section=appearance', phone: true, open: [{ click: '[data-tour="settings-theme"]' }], layer: overlay('settings-theme'), keys: [] },
  { id: 'settings-theme-editor', route: '/settings?section=appearance', phone: true, open: [{ click: '[data-tour="settings-theme"]', wait: 500 }, { click: '[data-theme-edit]' }], layer: overlay('settings-theme-editor'), keys: [] },
  { id: 'settings-quick-add', route: '/settings?section=device', open: [{ click: '[data-tour="settings-quick-add"]' }], layer: overlay('settings-quick-add') },
  // «Настроить бюджет» (Q36): the sheet from the Budget page's head.
  // «Категории и правила»: a category's actions, its editor, a rule's editor, the delete question.
  { id: 'category-details', route: '/money/categories', phone: 'only', open: [{ click: '[data-category-row] button' }], layer: overlay('category-details'), keys: ['category'] },
  { id: 'category-edit', route: '/money/categories?category=groceries', open: [{ click: '[data-category-edit]' }], layer: overlay('category-edit') },
  { id: 'rule-edit', route: '/money/categories?category=groceries', open: [{ click: '[data-category-rule-add]' }], layer: overlay('rule-edit') },
  { id: 'category-delete', route: '/money/categories?category=groceries', open: [{ click: '[data-category-delete]' }], layer: overlay('category-delete') },
  { id: 'category-move', route: '/money/categories?category=taxi', open: [{ click: '[data-category-parent]' }], layer: overlay('category-move') },
  { id: 'calc-compare', route: '/', phone: true, open: [{ eval: flag('/src/shared/lib/tools.ts', 'mod.openCalculator()'), wait: 900 }, { click: '[data-calc-compare]' }], layer: overlay('calc-compare') },
  { id: 'sync-pairing', route: '/', phone: true, open: [{ eval: SYNC_SESSION('pairing'), wait: 600 }], layer: overlay('sync-pairing'), cleanup: SYNC_RESET },

  // Automations
  { id: 'automation-wizard', route: '/automations', phone: true, open: [{ query: { new: 'blank' } }], layer: overlay('automation-wizard'), keys: ['new'] },
  { id: 'automation-salary', route: '/automations', phone: true, open: [{ query: { new: 'salary' } }], layer: overlay('automation-salary'), keys: ['new'] },
  { id: 'automation-save-share', route: '/automations', phone: true, open: [{ query: { new: 'save_share' } }], layer: overlay('automation-save-share'), keys: ['new'] },
  { id: 'reminder', route: '/money/regular?view=reminders', phone: true, open: [{ query: { new: 'reminder' } }], layer: overlay('reminder'), keys: ['new'] },
  { id: 'price-alert', route: '/automations/alerts', phone: true, open: [{ query: { new: 'alert' } }], layer: overlay('price-alert'), keys: ['new'] },
  { id: 'automation-edit', route: '/automations/journal?edit={automation}', phone: true, fresh: true, open: [{ wait: 900 }], layer: overlay('automation-edit'), keys: ['edit'] },
  // Q116: «Автоматизации» open the goal picker and a row's editor in the detail panel (a sheet on a phone).
  { id: 'automation-picker', route: '/automations', phone: 'only', open: [{ click: '[data-mine-create]' }], layer: '[data-automation-editor-sheet]', keys: ['new'] },
  { id: 'automation-editor', route: '/automations', phone: 'only', open: [{ query: { edit: '{automation}' } }], layer: '[data-automation-editor-sheet]', keys: ['edit'] },
  { id: 'automation-editor-panel', route: '/automations', open: [{ query: { edit: '{automation}' } }], layer: '[data-automation-editor-panel]', keys: ['edit'], focus: false, steady: true },
  // «Новое правило» / «Изменить» in the desktop detail panel (Q67): opens at its final size, not on defaults that grow.
  { id: 'confirm', route: '/automations/alerts', phone: true, open: [{ click: '[data-slot="confirm-button"]' }], layer: overlay('confirm') },
  { id: 'workflow-import', route: '/automations', open: [{ query: { import: '1' } }], layer: overlay('workflow-import'), keys: ['import'] },
  { id: 'workflow-vars', route: '/automations', phone: true, open: [{ query: { vars: '1' } }], layer: overlay('workflow-vars'), keys: ['vars'] },
  { id: 'sync-plan', route: '/', phone: 'only', open: [{ eval: SYNC_SESSION('awaiting_confirm'), wait: 600 }], layer: overlay('sync-plan'), cleanup: SYNC_RESET },
]
