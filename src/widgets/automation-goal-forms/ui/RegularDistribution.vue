<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { periodLabel } from '@/entities/operation-period'
import { useDistributionNames } from '@/entities/transaction'
import { DistributionEditor } from '@/features/income-distribute'
import { formatDayMonth } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { useRegularDistribution } from '../model/use-regular-distribution'

/**
 * «Куда раскладывать» of a regular income (boards «Distribution rule — Phone/Desktop»; spec B10, B11, B14; T89): the
 * ordered rows (`DistributionEditor` with «Оставлять на карте не меньше»), what to do when another sum arrives, and the
 * next payout as the stored rule resolves it. Saved into the income's operation template on its own button.
 */
const props = defineProps<{
  automation: Automation | null
  draft: TransactionInput | null
  name: string
  currency: string
  link: (templateId: string) => Promise<void>
}>()
const { t } = useI18n()
const names = useDistributionNames()
const rule = useRegularDistribution({
  automation: toRef(props, 'automation'),
  draft: toRef(props, 'draft'),
  name: toRef(props, 'name'),
  link: props.link,
})
const { rows, mode, keepMin, tried, preview, next, save } = rule
const MODES: OnOtherAmount[] = ['shrink_remainder', 'shrink_all', 'ask']
const payout = computed(() => next.data.value ?? null)
const when = computed(() => {
  const value = payout.value
  if (!value?.planned_at) return ''
  const day = formatDayMonth(value.planned_at)
  return value.period ? `${day} · ${periodLabel(value.period, t, value.planned_at.slice(0, 10))}` : day
})
</script>

<template>
  <section class="grid gap-4" data-regular-distribution data-tour="goal-regular-distribution">
    <h3 class="text-base font-semibold">{{ t('regularDistribution.title') }}</h3>
    <p v-if="!props.automation" class="text-sm text-muted-foreground">{{ t('regularDistribution.saveFirst') }}</p>
    <template v-else>
      <DistributionEditor
        v-model:rows="rows"
        v-model:keep-min="keepMin"
        :currency="props.currency"
        :income-store="rule.incomeStore.value"
        :preview="preview.data.value"
        :tried="tried"
        with-keep-min
      />
      <FormField :label="t('regularDistribution.other')">
        <ToggleGroup v-model="mode" type="single" variant="segmented" :spacing="1" class="w-full flex-wrap">
          <ToggleGroupItem v-for="entry in MODES" :key="entry" :value="entry" class="basis-full px-3" :data-regular-other="entry">
            {{ t(`regularDistribution.mode.${entry}`) }}
          </ToggleGroupItem>
        </ToggleGroup>
      </FormField>
      <div v-if="payout && when" class="grid gap-2 rounded-md border border-border p-3 text-sm" data-regular-next>
        <span class="font-medium">{{ t('regularDistribution.next', { when }) }}</span>
        <div v-for="(row, index) in payout.rows" :key="index" class="flex items-center justify-between gap-2">
          <span class="truncate text-muted-foreground">
            {{ names.title({ kind: row.row.kind, target: row.row.target, amount: row.amount, status: 'done' }) }}
            <template v-if="payout.cut.some((cut) => cut.row_index === index)"> · {{ t('regularDistribution.cut') }}</template>
          </span>
          <Money :amount="row.amount" :currency="props.currency" :convert="false" />
        </div>
      </div>
      <Button type="button" variant="outline" class="h-11 justify-self-start" :loading="save.isPending.value" data-regular-distribution-save @click="rule.submit">
        {{ t('regularDistribution.save') }}
      </Button>
    </template>
  </section>
</template>
