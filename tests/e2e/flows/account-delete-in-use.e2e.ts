import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

/** An empty account that a template names: «Удалить» opens the dialog with the template, the core refuses. */
async function accountWithTemplate(app: App, name: string): Promise<string> {
  return app.page.eval<string>(`${CALL}
    const store = await call('create_store', { input: { kind: 'bank', color: '', note: '', name: '${name}' } })
    await call('create_operation_template', { input: { name: '${name} template', kind: 'expense', store_id: store.id, categories: [], comment: '' } })
    const { queryClient } = await import('/src/app/providers/query/index.ts')
    await queryClient.invalidateQueries()
    return store.id`)
}

const DIALOG = '[data-overlay="account-delete"]'

for (const width of [1280, 390] as const) {
  test(`an account other records still name is not deleted: the dialog offers the archive (${width})`, async ({
    app,
  }) => {
    await app.unlock()
    const id = await accountWithTemplate(app, `In use ${width}`)
    await app.at(`/stores/${id}`, { width })
    await app.waitFor(
      `return document.querySelector('[data-tour="account-settings-danger"]') !== null`,
      'the danger card',
    )

    await app.page.eval(
      `const row = [...document.querySelectorAll('[data-tour="account-settings-danger"] button')].find((el) => el.textContent.trim().startsWith('Delete')); row.click(); return true`,
    )
    // The dialog names what refers to the account at once: no delete button, the archive is offered instead.
    await app.waitFor(
      `return document.querySelector('${DIALOG} [data-links-kind="template"]')?.textContent.includes('In use ${width} template')`,
      'the template that names the account',
    )
    expect(await app.exists(`${DIALOG} [data-confirm-action]`)).toBe(false)
    expect(await app.text(`${DIALOG} [data-links-archive]`)).toContain('Archive')
    // The core refuses too, whatever the screen offers.
    expect(
      await app.page.eval<string>(
        `${CALL} try { await call('delete_store', { id: '${id}' }); return 'deleted' } catch (err) { return String(err.code ?? err) }`,
      ),
    ).toContain('STORE_IN_USE')

    await app.click(`${DIALOG} [data-links-archive]`)
    await app.waitFor(
      `${CALL} return (await call('list_stores')).find((store) => store.id === '${id}')?.archived === true`,
      'the account archived',
    )
  })
}
