<script setup lang="ts">
import { type ComputedRef, computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ShoppingBasket } from 'lucide-vue-next'

import { CurrencyPicker } from '@/entities/currency'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { EmptyState } from '@/shared/ui/empty-state'
import { PropertyInfo } from '@/shared/ui/property-info'
import { SectionState } from '@/shared/ui/section-state'

import { shownCurrency } from '../../lib/personal-inflation'
import type { ReviewScreen } from '../../model/use-review'
import PersonalInflationFigure from './PersonalInflationFigure.vue'
import PersonalInflationLeftOut from './PersonalInflationLeftOut.vue'
import PersonalInflationMovers from './PersonalInflationMovers.vue'
import PersonalInflationOfficial from './PersonalInflationOfficial.vue'

/**
 * «Моя инфляция» (purchase-items W3.8): one currency at a time — the change of prices over its own span, the official
 * figure beside it, what rose and fell most and the products left out. Without a figure: how many products are ready
 * of how many needed, and the way to record a purchase.
 */
/** What it reads of its page: the personal inflation query and its answer (the reports page or «Итоги»). */
const props = defineProps<{
  screen: { queries: Pick<ReviewScreen['queries'], 'personal'>; personal: ComputedRef<PersonalInflation | null> }
}>()
const { t } = useI18n()
const query = computed(() => props.screen.queries.personal)
const report = computed(() => props.screen.personal.value)
const picked = ref<string | null>(null)
const shown = computed(() => shownCurrency(report.value, picked.value))
const figure = computed(() => shown.value?.figure ?? null)
const currencies = computed(() => (report.value?.currencies ?? []).map((entry) => entry.currency))
</script>

<template>
  <SectionState :loading="query.isPending.value" :error="query.error.value" skeleton="report" @retry="query.refetch()">
    <div class="grid gap-4" data-personal-inflation>
      <Card flush data-tour="personal-inflation">
        <div class="grid gap-4 p-4">
          <div class="flex min-h-10 min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <PropertyInfo :label="t('personalInflation.title')" :info="t('personalInflation.info')" label-class="text-base font-medium" />
            <div v-if="currencies.length > 1 && shown" class="w-24" data-personal-currency>
              <CurrencyPicker
                :model-value="shown.currency"
                :only="currencies"
                :notice="false"
                compact
                @update:model-value="(currency: string) => (picked = currency)"
              />
            </div>
          </div>
          <PersonalInflationFigure v-if="figure" :figure="figure" :official="shown?.official ?? null" />
          <template v-else>
            <EmptyState :icon="ShoppingBasket" :title="t('personalInflation.empty.title')" compact data-personal-empty>
              <template #description>
                <span class="block font-medium text-foreground" data-personal-ready>
                  {{ t('personalInflation.empty.ready', { ready: shown?.products_ready ?? 0, needed: report?.products_needed ?? 0 }) }}
                </span>
                {{ t('personalInflation.empty.hint') }}
              </template>
              <Button type="button" data-personal-first @click="openQuickAdd({ kind: 'payment' })">{{ t('personalInflation.empty.action') }}</Button>
            </EmptyState>
            <PersonalInflationOfficial v-if="shown?.official" :official="shown.official" />
          </template>
        </div>
      </Card>
      <PersonalInflationMovers v-if="figure && shown" :figure="figure" :currency="shown.currency" />
      <PersonalInflationLeftOut v-if="shown?.left_out.length" :key="shown.currency" :rows="shown.left_out" :figure="figure !== null" />
    </div>
  </SectionState>
</template>
