<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { Play, Repeat } from 'lucide-vue-next'

import { UtilityBillCard, UtilityMetersCard } from '@/widgets/utility-list'
import { useMineMenu } from '@/widgets/automation-list'
import { QuickContactField } from '@/widgets/quick-add'
import { RegularPaymentDialog } from '@/features/automation-edit'
import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'

import type { RegularRow } from '../lib/regular-rows'
import { useMonthAhead } from '../model/use-month-ahead'
import { useRegular } from '../model/use-regular'
import MonthAheadCard from './MonthAheadCard.vue'
import RegularCardHead from './RegularCardHead.vue'
import RegularRowLink from './RegularRowLink.vue'

/**
 * «Регулярные» (phone 481915, desktop 1028828; with utilities 483684 / 1112186): what the repeats still move this
 * month (the card leads to the payments calendar), the repeats and schemes, the subscriptions apart, and with utilities
 * their meters and the month's bill (they lead to «Коммунальные»). A repeat opens
 * «Регулярный платёж» here (`?edit=<id>`, a new one `?edit=new`); a scheme opens its card in «Автоматизации».
 * One reading column (owner, 27.11): month ahead → the list → subscriptions → the bill → the meters. The view «Платежи»
 * of «Регулярные» (`RegularPage`, Q33).
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const ahead = useMonthAhead()
const regular = useRegular()
const lists = computed(() => regular.lists.value)

const editId = computed(() => (typeof route.query.edit === 'string' ? route.query.edit : null))
const editing = computed(() => regular.automations.data.value?.find((entry) => entry.id === editId.value) ?? null)
const editOpen = computed({
  get: () => editId.value === 'new' || editing.value !== null,
  set: (open: boolean) => {
    if (!open) void router.replace({ query: { ...route.query, edit: undefined } })
  },
})
/** An exchange has no place on this form: it keeps the full one in «Автоматизации». */
const rowTo = (row: RegularRow) =>
  !row.automation
    ? { name: 'automations', query: { card: row.item.id } }
    : 'convert' in row.automation.template
      ? { name: 'automations', query: { edit: row.item.id } }
      : { query: { ...route.query, edit: row.item.id } }
const menuOf = useMineMenu()
const addTo = computed(() => ({ query: { ...route.query, edit: 'new' } }))
</script>

<template>
  <PageColumn data-regular-page>
    <RouterLink
      :to="{ query: { ...route.query, view: 'calendar' } }"
      class="rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      :aria-label="t('paymentsCalendar.title')"
      data-tour="regular-summary"
    >
      <MonthAheadCard :view="ahead" />
    </RouterLink>
    <Card flush class="overflow-hidden" data-tour="regular-list">
      <RegularCardHead :title="t('regularScreen.list')" :link="t('regularScreen.add')" :to="addTo" data-regular-add />
      <SectionState
        :loading="regular.pending.value"
        :error="regular.error.value"
        :empty="!lists.regular.length"
        :empty-title="t('regularScreen.empty')"
        :rows="4"
        skeleton="operations"
        @retry="regular.retry"
      >
        <ul class="divide-y divide-border">
          <li v-for="row in lists.regular" :key="row.item.id"><RegularRowLink :row="row" :icon="Repeat" :to="rowTo(row)" :actions="menuOf(row.item)" /></li>
        </ul>
      </SectionState>
    </Card>
    <Card v-if="lists.subscriptions.length" flush class="overflow-hidden" data-regular-subscriptions>
      <div class="flex items-center gap-1 px-4 pt-4 pb-2 text-base font-medium">
        {{ t('regularScreen.subscriptions') }} ·
        <Money :amount="lists.subscriptionsMonthly" :currency="lists.subscriptions[0]?.item.currency ?? undefined" :decimals="0" />
        {{ t('regularScreen.perMonth') }}
      </div>
      <ul class="divide-y divide-border">
        <li v-for="row in lists.subscriptions" :key="row.item.id"><RegularRowLink :row="row" :icon="Play" :to="rowTo(row)" :actions="menuOf(row.item)" plain /></li>
      </ul>
    </Card>
    <UtilityBillCard data-regular-bill />
    <UtilityMetersCard data-regular-meters />
  </PageColumn>
  <RegularPaymentDialog v-model:open="editOpen" :automation="editing">
    <template #contact="{ id, label, value, set }">
      <QuickContactField :id="id" :label="label" :placeholder="t('salaryEmployer.nobody')" :model-value="value" @update:model-value="set" />
    </template>
  </RegularPaymentDialog>
</template>
