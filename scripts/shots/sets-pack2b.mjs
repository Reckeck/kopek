/** Pack 2 · Money and `More`: bonuses and investments on a phone, the calculator, the month labels, the menu descriptions. */
/** The calculator is a dialog now (2026-12-02): every `calc` set opens it first. */
const OPEN_CALC = { eval: "const mod = await import('/src/shared/lib/tools.ts'); mod.openCalculator(); return true" }
export const pack2b = [
  { name: 'p2b-bonuses', route: '/transactions?view=bonuses', steps: [{ wait: 900 }] },
  { name: 'p2b-invest', route: '/capital?open=invest', steps: [{ wait: 900 }] },
  { name: 'p2b-calc', route: '/', steps: [OPEN_CALC, { wait: 1500 }, { eval: `document.querySelector('[data-calc-result]')?.scrollIntoView({ block: 'center' }); return true` }, { wait: 300 }] },
  {
    name: 'p2b-calc-withdrawal',
    route: '/',
    steps: [
      OPEN_CALC,
      { wait: 900 },
      { click: '[data-calc-advanced] button' },
      { click: '#calc-withdrawal-on' },
      { fill: ['#calc-withdrawal', '30000'] },
      { wait: 1200 },
      { eval: `document.querySelector('[data-calc-result]')?.scrollIntoView({ block: 'center' }); return true` },
      { wait: 300 },
    ],
  },
  { name: 'p2b-spending', route: '/money', steps: [{ wait: 1000 }] },
  { name: 'p2b-spending-12', route: '/money?from=2025-11&to=2026-10', steps: [{ wait: 1000 }] },
  { name: 'p2b-money-more', route: '/money', steps: [{ wait: 700 }, { click: '[data-tour="route-tabs-more"]' }, { wait: 500 }] },
  { name: 'p2b-profile-sheet', route: '/', steps: [{ wait: 700 }, { click: '[data-profile-trigger]' }, { wait: 500 }] },
]
