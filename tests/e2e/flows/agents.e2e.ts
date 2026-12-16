// Settings › Security › «Агенты» (spec vault-cli) on the mock: switch access on, pair the scripted agent by its code,
// give it rights, answer two «Разрешить» requests (allow, refuse), ignore a second click meant for the previous
// request, read the journal, undo two changes, revoke the agent; refuse a squatting pair request and keep the window.
import { expect, test } from '../harness/app'
import type { App } from '../harness/app'
import { URL_OF } from '../harness/in-page'

const AGENTS = `${URL_OF} const agents = await import(urlOf('shared/api/mock/commands-agents.ts'));`
const CALL = `${URL_OF} const { call } = await import(urlOf('shared/api/ipc.ts'));`

/** The approval dialog ignores input this long after a request shows (`ANSWER_GUARD_MS`). */
const GUARD_MS = 600
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

const agentsView = (app: App) => app.page.eval<AgentsView>(`${CALL} return await call('list_agents')`)

/** A real mouse press: a Reka menu opens on pointer down, not on `click()`. */
async function press(app: App, selector: string) {
  await app.waitFor(`return document.querySelector(${JSON.stringify(selector)}) !== null`, `${selector} to exist`)
  const [left, top] = await app.page.eval<
    [number, number]
  >(`const el = document.querySelector(${JSON.stringify(selector)})
    el.scrollIntoView({ block: 'center' })
    const rect = el.getBoundingClientRect()
    return [Math.round(rect.left + rect.width / 2), Math.round(rect.top + rect.height / 2)]`)
  await app.page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: left, y: top })
  for (const type of ['mousePressed', 'mouseReleased'])
    await app.page.send('Input.dispatchMouseEvent', { type, x: left, y: top, button: 'left', clickCount: 1 })
}

async function requestApproval(app: App) {
  const id = await app.page.eval<string>(`${AGENTS} return agents.requestMockAgentApproval().id`)
  await app.waitFor(
    `return document.querySelector('[data-agent-approval]')?.dataset.agentApprovalId === ${JSON.stringify(id)}`,
    'the «Разрешить» dialog',
  )
  await pause(GUARD_MS)
  return id
}

test('pair an agent, give it rights, answer its requests, read the journal, revoke it', async ({ app }) => {
  await app.unlock()
  await app.page.eval(`${AGENTS} agents.resetMockAgents(); return true`)
  await app.at('/settings?section=agents')
  await app.waitFor(`return document.querySelector('[data-agents-empty]') !== null`, 'the empty state')

  await app.click('[data-agents-access] [role="switch"]')
  await app.waitFor(`${CALL} return (await call('list_agents')).enabled`, 'access on')

  await app.waitFor(`return document.querySelector('[data-agents-pair]')?.disabled === false`, 'the pair button')
  await app.click('[data-agents-pair]')
  await app.waitFor(
    `return document.querySelector('[data-agent-pair-code]')?.textContent.trim() === '314 159'`,
    'the code',
  )
  expect(await app.text('[data-agent-pair-request]')).toContain('Помощник')
  expect(await app.text('[data-agent-pair-process]')).toBe('kopek-cli · process 48213')
  await app.click('[data-agent-pair-confirm]')
  await app.waitFor(`return document.querySelector('[data-agent-rights]') !== null`, 'the rights editor')
  const [paired] = (await agentsView(app)).agents
  expect(paired && Object.values(paired.rights).every((level) => level === 'none')).toBe(true)

  await app.click('[data-agent-area="operations"] [data-agent-level="read_write"]')
  await app.click('[data-agent-area="reports"] [data-agent-level="read"]')
  await app.click('[data-form-dialog-submit]')
  await app.waitFor(
    `${CALL} const [agent] = (await call('list_agents')).agents; return agent.rights.operations === 'read_write' && agent.rights.reports === 'read'`,
    'rights saved',
  )
  await app.waitFor(`return document.querySelector('[data-agent-rights]') === null`, 'the editor closed')
  expect(await app.text('[data-agents-mcp]')).toContain('kopek-cli mcp')
  await app.page.eval(`document.querySelector('[data-agents-mcp]').scrollIntoView({ block: 'center' }); return true`)
  await app.screenshot('agents-mcp-1280')
  await app.waitFor(
    `return document.querySelector('[data-agent-summary]')?.textContent.includes('Write: 1')`,
    'the rights summary',
  )

  const allowed = await requestApproval(app)
  expect(await app.text('[data-agent-approval-command]')).toBe('Delete operations')
  expect(await app.text('[data-agent-approval-more]')).toBe('and 2 more')
  await app.click('[data-agent-approval-allow]')
  await app.waitFor(`return document.querySelector('[data-agent-approval]') === null`, 'the dialog closed after Allow')
  expect(await app.page.eval(`${CALL} return (await call('list_agent_approvals')).length`)).toBe(0)

  const refused = await requestApproval(app)
  expect(refused).not.toBe(allowed)
  await app.click('[data-agent-approval-refuse]')
  await app.waitFor(`return document.querySelector('[data-agent-approval]') === null`, 'the dialog closed after Refuse')

  // Two requests: a second click right after the first is answered never answers the next one.
  const first = await requestApproval(app)
  const next = await app.page.eval<string>(
    `${AGENTS} return agents.requestMockAgentApproval({ agent_id: 'agent-mock-other', agent_name: 'Другой' }).id`,
  )
  await app.click('[data-agent-approval-allow]')
  await app.waitFor(
    `return document.querySelector('[data-agent-approval]')?.dataset.agentApprovalId === ${JSON.stringify(next)}`,
    'the next request in the dialog',
  )
  await app.click('[data-agent-approval-allow]')
  await pause(300)
  const waiting = await app.page.eval<string[]>(
    `${CALL} return (await call('list_agent_approvals')).map((one) => one.id)`,
  )
  expect(waiting).toEqual([next])
  expect(first).not.toBe(next)
  await pause(GUARD_MS)
  await app.click('[data-agent-approval-refuse]')
  await app.waitFor(`return document.querySelector('[data-agent-approval]') === null`, 'the next one refused')

  await app.click('[data-agents-journal]')
  await app.waitFor(`return document.querySelectorAll('[data-agent-journal-line]').length >= 5`, 'journal lines')
  const kinds = await app.page.eval<string[]>(
    `return [...document.querySelectorAll('[data-agent-journal-line]')].map((el) => el.dataset.kind)`,
  )
  expect(kinds).toEqual(expect.arrayContaining(['change', 'read', 'refused']))
  expect(await app.text('[data-agent-journal]')).toContain('×4')

  // «Отменить»: a one-record change goes at once, the allowed deletion of 14 asks first.
  const line = (command: string) => `[data-agent-journal-line][data-kind="change"][data-command="${command}"]`
  await app.click(`${line('update_contact')} [data-agent-journal-undo]`)
  await app.waitFor(
    `return document.querySelector(${JSON.stringify(line('update_contact'))})?.textContent.includes('undone') && !document.querySelector(${JSON.stringify(`${line('update_contact')} [data-agent-journal-undo]`)})`,
    'the single change undone without a question',
  )
  await app.click(`${line('delete_transactions')} [data-agent-journal-undo]`)
  await app.waitFor(`return document.querySelector('[data-confirm-action]') !== null`, 'the undo question')
  await app.click('[data-confirm-action]')
  await app.waitFor(
    `return document.querySelector(${JSON.stringify(line('delete_transactions'))})?.textContent.includes('undone')`,
    'the deletion undone',
  )
  await app.waitFor(`return document.querySelector('[data-confirm-action]') === null`, 'the question closed')
  expect(
    await app.page.eval(
      `${CALL} return (await call('get_agent_journal')).filter((one) => one.command === 'undo').length`,
    ),
  ).toBe(2)
  await app.press('Escape')
  await app.waitFor(`return document.querySelector('[data-agent-journal]') === null`, 'the journal closed')

  await press(app, '[data-agent-row] button[aria-haspopup="menu"]')
  await app.clickText('[role="menuitem"]', '^Revoke$')
  await app.click('[data-confirm-action]')
  await app.waitFor(`${CALL} return (await call('list_agents')).agents[0].revoked_at !== null`, 'revoked')
  await app.waitFor(`return document.querySelector('[data-agents-revoked]') !== null`, 'the revoked list')
  expect(await app.exists('[data-agents-empty]')).toBe(true)
})

test('refuse a squatting pair request: the window stays open for the next one', async ({ app }) => {
  await app.unlock()
  await app.page.eval(`${AGENTS} agents.resetMockAgents(); return true`)
  await app.page.eval(`${CALL} await call('set_agent_access', { enabled: true }); return true`)
  await app.at('/settings?section=agents')
  await app.waitFor(`return document.querySelector('[data-agents-pair]')?.disabled === false`, 'the pair button')
  await app.click('[data-agents-pair]')
  await app.waitFor(`return document.querySelector('[data-agent-pair-request]') !== null`, 'the request')
  await app.click('[data-agent-pair-reject]')
  await app.waitFor(`return document.querySelector('[data-agent-pair-waiting]') !== null`, 'waiting for the next one')
  const view = await agentsView(app)
  expect(view.pairing?.request).toBeNull()
  expect(view.pairing?.expires_in_secs).toBeGreaterThan(0)
  expect(view.agents).toHaveLength(0)
})
