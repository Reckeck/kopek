<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { NewSubAccountDialog, useSubAccountTemplates } from '@/features/subaccount-create'
import { SectionState } from '@/shared/ui/section-state'

import { balanceLine } from '../../lib/balance-line'
import { useAccount } from '../../model/use-account'
import { useCashBreakdown } from '../../model/use-cash-wallet'
import { walletLocation } from '../../lib/wallet-views'
import AccountAbout from '../AccountAbout.vue'
import AccountActions from '../AccountActions.vue'
import AccountBalance from '../AccountBalance.vue'
import AccountOperations from '../AccountOperations.vue'
import CashCurrencies from '../CashCurrencies.vue'
import SubAccounts from '../SubAccounts.vue'

/**
 * The account's own view of its page (mockup «10 Accounts», «Account — Bank card»: boards 386151 desktop, 385143 phone):
 * the sum, the chips, the sub-accounts, the latest operations and «О счёте». One reading column on
 * a desktop and a phone alike (owner, 27.11; Q26), in the board's phone order. The account's note
 * («Цвет и заметка») is a quiet line under the title; no board draws it, so it leads the page. Cash shows its money
 * by currency in place of the sub-accounts.
 */
const { t } = useI18n()
const route = useRoute()
const id = computed(() => String(route.params.id ?? ''))
const { overview, recent, months } = useAccount(id)

const data = computed(() => overview.data.value)
const store = computed(() => data.value?.store)
const line = computed(() => (store.value ? balanceLine(store.value, months.data.value ?? []) : null))
const templates = useSubAccountTemplates(store, computed(() => data.value?.can_add_child ?? false))
const canAddSub = computed(() => templates.value.length > 0)
const subOpen = ref(false)
/** Cash is one wallet by currency: its rows replace the sub-accounts once there is more than one currency, or old pockets. */
const cash = useCashBreakdown(data)
const showCash = computed(
  () =>
    store.value?.kind === 'cash' &&
    (cash.value.held.length + cash.value.archived.length > 1 || (data.value?.children.length ?? 0) > 0),
)
const history = computed(() => walletLocation(id.value, 'history'))
const kind = computed(() => {
  const value = store.value
  if (!value) return ''
  return value.sub_type ? t(`subType.${value.sub_type}`) : t(`stores.kind.${value.kind}`)
})
</script>

<template>
  <SectionState
    :loading="overview.isPending.value || months.isPending.value"
    :error="overview.error.value"
    skeleton="report"
    @retry="overview.refetch()"
  >
    <!-- One reading column (owner, 27.11; Q26): balance → actions → sub-accounts or cash → operations → about. -->
    <div v-if="data && store" class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6" data-account-page>
      <p v-if="store.note.trim()" class="line-clamp-3 px-1 text-sm whitespace-pre-line text-muted-foreground lg:-mb-2" data-account-note>
        {{ store.note.trim() }}
      </p>
      <AccountBalance :label="`${store.name} · ${kind}`" :amount="data.subtree_base" :currency="data.base_currency" :line="line" :to="history" />
      <AccountActions
        :store-id="store.id"
        :name="store.name"
        :currency="data.base_currency"
        :can-add-sub="canAddSub"
        @add-sub="subOpen = true"
      />
      <CashCurrencies v-if="showCash" :overview="data" :breakdown="cash" />
      <SubAccounts v-else-if="data.children.length" :overview="data" :can-add="canAddSub" @add="subOpen = true" />
      <AccountOperations :store-id="store.id" :query="recent" />
      <AccountAbout :store="store" />
      <NewSubAccountDialog v-model:open="subOpen" :parent="store" :templates="templates" />
    </div>
  </SectionState>
</template>
