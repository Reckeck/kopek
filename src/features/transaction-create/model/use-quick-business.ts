import { computed } from 'vue'
import type { Ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { useModule } from '@/shared/lib/modules'

import { isTwoWalletKind, type QuickFormState } from '../lib/quick-form'

/**
 * What quick add knows about the business (ADR 07): whether the business taxes block is on, the reserve rule, and the
 * business flag of the form's wallets. Reads the same queries as the tax settings and the accounts. Without the
 * module «Бизнес» its chips and notes stay away, unless the operation already carries a business mark (D2).
 */
export function useQuickBusiness(form: Ref<QuickFormState>) {
  const taxes = useQuery({
    queryKey: ['tax-settings', null],
    queryFn: () => call<TaxSettingsView>('get_tax_settings', { year: null }),
  })
  const stores = useQuery({ queryKey: ['stores'], queryFn: () => call<Store[]>('list_stores') })
  const module = useModule('business')
  const businessOf = (id: string) => Boolean(stores.data.value?.find((store) => store.id === id)?.business)
  const on = computed(() => {
    const settings = taxes.data.value?.settings
    const marked = (form.value.tax?.business ?? null) !== null || (form.value.tax?.income_kind ?? null) !== null
    return Boolean(settings?.enabled && settings.regime !== 'none' && (module.on.value || marked))
  })
  const accountBusiness = computed(() => businessOf(form.value.storeId))
  /** «Вывод на личные»: a transfer from a business wallet to a personal one. */
  const withdrawal = computed(
    () =>
      isTwoWalletKind(form.value.kind) &&
      !form.value.toContactId &&
      Boolean(form.value.toStoreId) &&
      accountBusiness.value &&
      !businessOf(form.value.toStoreId),
  )
  const reserve = computed(() => taxes.data.value?.settings.reserve)
  return { on, accountBusiness, withdrawal, reserve }
}
