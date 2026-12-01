import { expect, test, type App } from '../harness/app'

const CALL = `const { call } = await import('/src/shared/api/ipc.ts');`

/** An empty account that a template names: the page still shows «Удалить» (its counts are those of the screen), the core refuses. */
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
    await app.waitFor(`return document.querySelector('${DIALOG} [data-confirm-action]') !== null`, 'the delete dialog')
    await app.click(`${DIALOG} [data-confirm-action]`)

    // The refusal turns the dialog into the archive offer; the account is still there.
    await app.waitFor(
      `return document.querySelector('${DIALOG}')?.textContent.includes('used by other records')`,
      'the archive offer',
    )
    expect(await app.text(`${DIALOG} [data-confirm-action]`)).toContain('Archive')
    expect(
      await app.page.eval<boolean>(`${CALL} return (await call('list_stores')).some((store) => store.id === '${id}')`),
    ).toBe(true)

    await app.click(`${DIALOG} [data-confirm-action]`)
    await app.waitFor(
      `${CALL} return (await call('list_stores')).find((store) => store.id === '${id}')?.archived === true`,
      'the account archived',
    )
  })
}
