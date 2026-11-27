<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'

import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'

import { useAccountSettings } from '../model/use-account-settings'
import AccountingCard from './AccountingCard.vue'
import ChangeDialog from './ChangeDialog.vue'
import DangerCard from './DangerCard.vue'
import GeneralCard from './GeneralCard.vue'

/**
 * An account's settings, «О счёте» (mockup «10 Accounts»: boards 1025421 desktop, 389596 phone):
 * «Общее», «Учёт», «Опасная зона» in one reading column (owner, 27.11; Q26).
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
    <!-- One reading column (owner, 27.11; Q26): general → accounting → danger. -->
    <PageColumn v-if="data" data-account-settings>
      <GeneralCard :overview="data" @change="changeOpen = true" />
      <AccountingCard :store="data.store" />
      <DangerCard :overview="data" @change="changeOpen = true" />
      <ChangeDialog v-model:open="changeOpen" :store="data.store" :tx-count="data.tx_count" />
    </PageColumn>
  </SectionState>
</template>
