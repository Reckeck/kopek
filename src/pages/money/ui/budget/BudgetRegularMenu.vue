<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, Plus, Repeat } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { AdaptivePanel } from '@/shared/ui/adaptive-panel'
import { Button } from '@/shared/ui/button'

import type { BudgetPage } from '../../model/use-budget-page'
import BarButton from './BarButton.vue'

/**
 * «Регулярные ▾»: this month's regular payments with the day, the amount and a tick when one has run, «Новый
 * автоплатёж» and the way to every automation. At the simple level the editor opens over this page, at the advanced
 * level on «Автоматизации».
 */
const props = defineProps<{ page: BudgetPage }>()
const { t } = useI18n()
const open = ref(false)

const go = (target: Parameters<BudgetPage['openEditor']>[0]) => {
  open.value = false
  props.page.openEditor(target)
}
const ROW = 'h-auto min-h-10 w-full justify-between gap-3 px-2 py-1.5 font-normal'
</script>

<template>
  <AdaptivePanel v-model:open="open" :title="t('budgetPage.bar.regular')" overlay="budget-regular-menu" width="w-[min(20rem,calc(100vw-2rem))]" align="start">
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
    <ul class="grid" data-regular-menu>
      <li v-for="row in props.page.rows.value" :key="row.item.id">
        <Button variant="row" :class="ROW" data-regular-item @click="go(props.page.editorOf(row.item))">
          <span class="min-w-0 truncate text-sm font-medium">{{ row.item.name }}</span>
          <span class="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground">
            {{ t('budgetPage.regular.day', { day: row.day }) }} ·
            <Money :amount="row.item.amount ?? '0'" :currency="row.item.asset?.symbol ?? props.page.currency.value" :decimals="0" :flow="row.income ? 'income' : undefined" />
            <Check v-if="row.paid" class="size-4 text-success" :aria-label="t('budgetPage.regular.paid')" />
          </span>
        </Button>
      </li>
      <li v-if="!props.page.rows.value.length" class="px-2 py-2 text-sm text-muted-foreground">{{ t('budgetPage.regular.none') }}</li>
      <li class="my-1 border-t border-border" aria-hidden="true" />
      <li>
        <Button variant="row" :class="ROW" data-regular-new @click="go(props.page.newRegularTo())">
          {{ t('budgetPage.regular.new') }}<Plus class="size-4 text-muted-foreground" />
        </Button>
      </li>
      <li>
        <Button variant="row" :class="ROW" data-regular-all @click="go({ name: 'automations' })">
          {{ t('budgetPage.regular.all') }}
        </Button>
      </li>
    </ul>
  </AdaptivePanel>
</template>
