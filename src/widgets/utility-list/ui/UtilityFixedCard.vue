<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { House } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

import { utilityLink } from '../lib/utility-link'
import { fixedAmountOf } from '../lib/utility-rows'
import { useUtilityOverview } from '../model/use-utility-overview'
import UtilityCardHead from './UtilityCardHead.vue'
import UtilityRow from './UtilityRow.vue'

/**
 * «Без счётчика» (boards 482279, 1029216): the fixed items and the rent with their month's sum; a row opens the item,
 * «Статья ›» a new one. Renders nothing without such items.
 */
const props = defineProps<{ propertyId?: string }>()
const { t } = useI18n()
const view = useUtilityOverview(() => props.propertyId)

function subtitle(item: UtilityItem) {
  if (!('housing' in item.kind)) return t('utilitiesScreen.fixed.fixed')
  const day = t('utilitiesScreen.fixed.day', { day: item.kind.housing.due_day })
  return item.kind.housing.automation_id ? `${day} · ${t('utilitiesScreen.fixed.automated')}` : day
}
</script>

<template>
  <Card v-if="view.fixed.value.length" flush class="overflow-hidden" data-utility-fixed>
    <UtilityCardHead :title="t('utilitiesScreen.fixed.title')" :link="t('utilitiesScreen.fixed.add')" :to="utilityLink({ item: 'new' }, props.propertyId)" />
    <div class="divide-y divide-border">
      <UtilityRow
        v-for="item in view.fixed.value"
        :key="item.id"
        :to="utilityLink({ item: item.id }, props.propertyId)"
        :title="item.name"
        :subtitle="subtitle(item)"
        :icon="House"
        :sum="{ amount: fixedAmountOf(item), currency: item.currency }"
      >
        <template #value><Money :amount="fixedAmountOf(item)" :currency="item.currency" :decimals="0" /></template>
      </UtilityRow>
    </div>
  </Card>
</template>
