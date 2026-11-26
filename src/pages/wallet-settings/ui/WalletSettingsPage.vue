<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

import { SectionState } from '@/shared/ui/section-state'

import { useAccountSettings } from '../model/use-account-settings'
import AccountingCard from './AccountingCard.vue'
import ChangeDialog from './ChangeDialog.vue'
import DangerCard from './DangerCard.vue'
import GeneralCard from './GeneralCard.vue'

/**
 * An account's settings, «О счёте» (mockup «10 Accounts»: boards 1025421 desktop, 389596 phone):
 * «Общее» on the left, «Учёт» over «Опасная зона» on the right on a desktop, one column on a phone.
 */
const route = useRoute()
const id = computed(() => String(route.params.id ?? ''))
const overview = useAccountSettings(id)
const data = computed(() => overview.data.value)
const changeOpen = ref(false)
</script>

<template>
  <SectionState
    :loading="overview.isPending.value"
    :error="overview.error.value"
    skeleton="report"
    @retry="overview.refetch()"
  >
    <div v-if="data" class="grid items-start gap-4 lg:grid-cols-2 lg:gap-6">
      <GeneralCard :overview="data" @change="changeOpen = true" />
      <div class="grid gap-4 lg:gap-6">
        <AccountingCard :store="data.store" />
        <DangerCard :overview="data" @change="changeOpen = true" />
      </div>
      <ChangeDialog v-model:open="changeOpen" :store="data.store" :tx-count="data.tx_count" />
    </div>
  </SectionState>
</template>
