<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus, Repeat } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { PickerRow } from '@/shared/ui/picker-sheet'

import type { RegularRow } from '../../lib/regular-menu'
import type { BudgetPage } from '../../model/use-budget-page'
import BarButton from './BarButton.vue'

/**
 * «Регулярные ▾»: this month's regular payments — the ones the caption counts — with the day, «оплачено» when one has
 * run and the amount, then «Новый автоплатёж». The app's picker surface (`PickerRow`): a long name is cut, the amount
 * never is, so nothing scrolls sideways. At the simple level the editor opens over this page, at the advanced level
 * on «Автоматизации».
 */
const props = defineProps<{ page: BudgetPage }>()
const { t } = useI18n()
const open = ref(false)

const go = (target: Parameters<BudgetPage['openEditor']>[0]) => {
  open.value = false
  props.page.openEditor(target)
}
const when = (row: RegularRow) => {
  const day = t('budgetPage.regular.day', { day: row.day })
  return row.paid ? `${day} · ${t('budgetPage.regular.paid')}` : day
}
</script>

<template>
  <AdaptivePanel
    v-model:open="open"
    surface="picker"
    :title="t('budgetPage.bar.regular')"
    overlay="budget-regular-menu"
    width="w-[min(20rem,calc(100vw-2rem))]"
    align="start"
  >
    <template #trigger>
      <BarButton :icon="Repeat" :label="t('budgetPage.bar.regular')" menu data-bar="regular">
        <template #state>
          <template v-if="props.page.regular.value.count">
            {{ props.page.regular.value.count }}
            <template v-if="props.page.regular.value.sum">
              ·
              <Money :amount="props.page.regular.value.sum" :currency="props.page.regular.value.currency" :decimals="0" />
              <template v-if="props.page.regular.value.other"> + …</template>
            </template>
          </template>
          <template v-else>{{ t('budgetPage.bar.regularNone') }}</template>
        </template>
      </BarButton>
    </template>
    <ul class="grid min-w-0" data-regular-menu>
      <li v-for="row in props.page.rows.value" :key="row.item.id" class="min-w-0">
        <PickerRow :title="row.item.name" :subtitle="when(row)" data-regular-item @click="go(props.page.editorOf(row.item))">
          <template #amount>
            <Money :amount="Math.abs(Number(row.item.amount))" :currency="row.item.asset?.symbol ?? props.page.currency.value" :decimals="0" />
          </template>
        </PickerRow>
      </li>
      <li v-if="!props.page.rows.value.length" class="px-2 py-2 text-sm text-muted-foreground">{{ t('budgetPage.regular.none') }}</li>
      <li class="mx-2 my-1 border-t border-border" aria-hidden="true" />
      <li class="min-w-0">
        <PickerRow :title="t('budgetPage.regular.new')" data-regular-new @click="go(props.page.newRegularTo())">
          <template #icon><Plus /></template>
        </PickerRow>
      </li>
    </ul>
  </AdaptivePanel>
</template>
