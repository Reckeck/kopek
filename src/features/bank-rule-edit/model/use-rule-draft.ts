import { computed, ref, watch, type Ref } from 'vue'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useSettingsStore } from '@/shared/store/settings'

/**
 * A rule being marked on one notification: the core cuts the text and guesses the marks, and after every tap says what
 * the rule reads now and how many waiting notifications it fits.
 */
export function useRuleDraft(bank: Ref<string>, text: Ref<BankText | null>) {
  const queryClient = useQueryClient()
  const settings = useSettingsStore()
  const draft = ref<BankRuleDraft | null>(null)
  const failed = ref(false)

  watch(
    text,
    async (now) => {
      draft.value = null
      failed.value = false
      if (!now) return
      try {
        const found = await call<BankRuleDraft>('suggest_bank_rule', { input: { bank: bank.value, text: now } })
        // Another notification may have been opened meanwhile.
        if (text.value === now) draft.value = { ...found, currency: settings.baseCurrency.toUpperCase() }
      } catch {
        failed.value = text.value === now
      }
    },
    { immediate: true },
  )

  const options = () => {
    const input = { bank: bank.value, text: text.value, draft: draft.value }
    return {
      queryKey: ['bank-rule-preview', input],
      queryFn: () => call<BankRulePreview>('preview_bank_rule', { input }),
      gcTime: 0,
    }
  }
  const query = useQuery(
    computed(() => ({ ...options(), enabled: draft.value !== null, placeholderData: keepPreviousData })),
  )
  const preview = computed(() => (draft.value ? query.data.value : undefined))
  /** What the draft is at this moment, not at the last answer. */
  const check = () => queryClient.fetchQuery(options())
  return { draft, failed, preview, check }
}
