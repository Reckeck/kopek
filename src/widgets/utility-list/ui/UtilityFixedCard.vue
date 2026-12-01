<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { House } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

import { fixedAmountOf } from '../lib/utility-rows'
import { useUtilityLink } from '../model/use-utility-link'
import { useUtilityOverview } from '../model/use-utility-overview'
import UtilityCardHead from './UtilityCardHead.vue'
import UtilityRow from './UtilityRow.vue'

/**
 * «Без счётчика» (boards 482279, 1029216): the fixed items and the rent with their month's sum; a row opens the item,
 * «Статья ›» a new one. Renders nothing without such items.
 */
/** `inPlace`: the sheets open over the page the card is on (a home's page, Q74), not on «Коммунальные». */
const props = defineProps<{ propertyId?: string; inPlace?: boolean }>()
const link = useUtilityLink(props)
const { t } = useI18n()
const view = useUtilityOverview(() => props.propertyId)

function subtitle(item: UtilityItem) {
  if (!('housing' in item.kind)) return t('utilitiesScreen.fixed.fixed')
  const day = t('utilitiesScreen.fixed.day', { day: item.kind.housing.due_day })
  return item.kind.housing.automation_id ? `${day} · ${t('utilitiesScreen.fixed.automated')}` : day
}
</script>

<template>
  <Card v-if="view.fixed.value.length || props.inPlace" flush class="overflow-hidden" data-utility-fixed>
    <UtilityCardHead :title="t('utilitiesScreen.fixed.title')" :link="t('utilitiesScreen.fixed.add')" :to="link({ item: 'new' })" />
    <div class="divide-y divide-border">
      <UtilityRow
        v-for="item in view.fixed.value"
        :key="item.id"
        :to="link({ item: item.id })"
        :backdate="link({ backdate: item.id })"
        :item-id="item.id"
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
