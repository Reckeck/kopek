<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { Dialog } from '@/shared/ui/dialog'
import { SectionState } from '@/shared/ui/section-state'

import { useAccountSettings } from '../../model/use-account-settings'
import AccountingCard from './AccountingCard.vue'
import ChangeDialog from './ChangeDialog.vue'
import DangerCard from './DangerCard.vue'
import GeneralCard from './GeneralCard.vue'

/**
 * An account's settings, «О счёте» (mockup «10 Accounts»: boards 1025421 desktop, 389596 phone), as a sheet over its
 * page (Q49: no `/stores/:id/settings`): «Общее», «Учёт», «Опасная зона» in one column.
 */
const props = defineProps<{ storeId: string }>()
const open = defineModel<boolean>('open', { default: false })
const { t } = useI18n()
const overview = useAccountSettings(computed(() => props.storeId))
const data = computed(() => overview.data.value)
const changeOpen = ref(false)
</script>

<template>
  <Dialog v-model:open="open" :title="t('walletSettings.nav')" size="bill" overlay="wallet-settings">
    <SectionState :loading="overview.isPending.value" :error="overview.error.value" skeleton="report" @retry="overview.refetch()">
      <div v-if="data" class="grid grid-cols-[minmax(0,1fr)] gap-4" data-account-settings>
        <GeneralCard :overview="data" @change="changeOpen = true" />
        <AccountingCard :store="data.store" />
        <DangerCard :overview="data" @change="changeOpen = true" />
        <ChangeDialog v-model:open="changeOpen" :store="data.store" :tx-count="data.tx_count" />
      </div>
    </SectionState>
  </Dialog>
</template>
