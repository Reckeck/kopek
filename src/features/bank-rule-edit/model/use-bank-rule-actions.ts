import { useMutation, useQueryClient } from '@tanstack/vue-query'

import { BANK_KEYS } from '@/entities/bank-op'
import { call } from '@/shared/api/ipc'

/** Adding and removing the apps Kopek reads, saving and deleting the rules of an app. */
export function useBankRuleActions() {
  const queryClient = useQueryClient()
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: BANK_KEYS.inbox })
    void queryClient.invalidateQueries({ queryKey: BANK_KEYS.state })
  }

  const addApp = useMutation({
    mutationFn: async (app: AddBankAppInput) => {
      const id = await call<string>('add_bank_app', { input: app })
      // What the app shows right now is the first sample; without the access there is nothing to bring yet.
      await call('collect_bank_push').catch(() => null)
      return id
    },
    onSettled: refresh,
    meta: { success: 'bankRule.app.added', error: 'bankRule.app.addFailed' },
  })
  const removeApp = useMutation({
    mutationFn: (bank: string) => call('remove_bank_app', { input: { bank } }),
    onSettled: refresh,
    meta: { success: 'bankRule.app.removed', error: 'bankRule.app.removeFailed' },
  })
  const saveRule = useMutation({
    mutationFn: (input: SaveBankRuleInput) => call('save_bank_rule', { input }),
    onSettled: refresh,
    meta: { success: 'bankRule.saved', error: 'bankRule.saveFailed' },
  })
  const deleteRule = useMutation({
    mutationFn: ({ bank, rule }: SaveBankRuleInput) =>
      call('delete_bank_rule', { input: { bank, rule_id: rule.id } satisfies DeleteBankRuleInput }),
    onSettled: refresh,
    meta: {
      success: 'bankRule.deleted',
      error: 'bankRule.deleteFailed',
      undo: (_data: unknown, input: unknown) => call('save_bank_rule', { input: input as SaveBankRuleInput }),
    },
  })
  return { addApp, removeApp, saveRule, deleteRule }
}
