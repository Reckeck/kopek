/** The README and docs screenshots: Home, a shared event and the people page. `mise run shots -- docs --width 1440,390 --theme light,dark`. */
export const docs = [
  { name: 'docs-home', route: '/', steps: [{ wait: 1500 }] },
  { name: 'docs-event', route: '/money/together/mock-event-skewers', steps: [{ wait: 1500 }] },
  { name: 'docs-people', route: '/contacts', steps: [{ wait: 1500 }] },
]
