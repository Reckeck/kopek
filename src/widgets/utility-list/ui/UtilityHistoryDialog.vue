<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useQueries } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'
import { Dialog } from '@/shared/ui/dialog'
import { EmptyState } from '@/shared/ui/empty-state'

import { useUtilityOverview } from '../model/use-utility-overview'
import UtilityHistory from './UtilityHistory.vue'

/**
 * «История ›» of the home's block: every meter's last months — the readings, corrected or removed in place, and the
 * payments, each opening its operation; a home without a meter gets an empty state. The mockup draws no board of it; it is the list the old meter card held.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ propertyId?: string }>()
const { t } = useI18n()
const view = useUtilityOverview(() => props.propertyId)

const meters = computed(() =>
  (view.items.data.value ?? []).filter(
    (item) => item.active && item.property_id === view.propertyId.value && 'metered' in item.kind,
  ),
)
const trends = useQueries({
  queries: computed(() =>
    meters.value.map((item) => ({
      queryKey: ['utility-trend', item.id],
      queryFn: () => call<UtilityTrend>('get_meter_trend', { itemId: item.id }),
      enabled: open.value,
    })),
  ),
})
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="utility-history" :title="t('utilitiesScreen.history.title')">
    <div class="grid gap-5" data-utility-history>
      <EmptyState v-if="!view.items.isPending.value && !meters.length" compact :description="t('utilitiesScreen.history.empty')" data-utility-history-empty />
      <section v-for="(item, index) in meters" :key="item.id" class="grid gap-1">
        <h4 class="text-sm font-medium">{{ item.name }}</h4>
        <UtilityHistory :item="item" :months="trends[index]?.data?.months ?? []" />
      </section>
    </div>
  </Dialog>
</template>
