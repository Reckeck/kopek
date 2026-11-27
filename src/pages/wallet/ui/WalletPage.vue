<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { SectionState } from '@/shared/ui/section-state'

import { balanceLine } from '../lib/balance-line'
import { useAccount } from '../model/use-account'
import AccountAbout from './AccountAbout.vue'
import AccountActions from './AccountActions.vue'
import AccountBalance from './AccountBalance.vue'
import AccountOperations from './AccountOperations.vue'
import SubAccounts from './SubAccounts.vue'

/**
 * An account's page (mockup «10 Accounts», «Account — Bank card»: boards 386151 desktop, 385143 phone):
 * the sum, the chips, the sub-accounts, the latest operations and «О счёте». On a desktop the
 * operations sit under the sum on the left and the sub-accounts with «О счёте» on the right; on a
 * phone it is one column in the board's order (`order-*` over the columns' `contents`).
 */
const { t } = useI18n()
const route = useRoute()
const id = computed(() => String(route.params.id ?? ''))
const { overview, recent, months } = useAccount(id)

const data = computed(() => overview.data.value)
const store = computed(() => data.value?.store)
const line = computed(() => (store.value ? balanceLine(store.value, months.data.value ?? []) : null))
const history = computed(() => ({ name: 'wallet-history', params: { id: id.value } }))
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
    <div v-if="data && store" class="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
      <div class="contents lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-6">
        <AccountBalance
          class="order-1"
          :label="`${store.name} · ${kind}`"
          :amount="data.subtree_base"
          :currency="data.base_currency"
          :line="line"
          :to="history"
        />
        <AccountActions class="order-2" :store-id="store.id" :name="store.name" :currency="data.base_currency" />
        <AccountOperations class="order-4" :store-id="store.id" :query="recent" />
      </div>
      <div class="contents lg:flex lg:w-105 lg:shrink-0 lg:flex-col lg:gap-6">
        <SubAccounts v-if="data.children.length" class="order-3" :overview="data" />
        <AccountAbout class="order-5" :store="store" />
      </div>
    </div>
  </SectionState>
</template>
