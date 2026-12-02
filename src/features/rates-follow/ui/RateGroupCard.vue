<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowDown, ArrowUp, Coins, Star, Trash2 } from 'lucide-vue-next'

import { CurrencyPicker, Money, currencyName } from '@/entities/currency'
import { formatPct } from '@/shared/lib/format'
import { ActionMenu } from '@/shared/ui/action-menu'
import type { UiAction } from '@/shared/ui/context-menu'
import { ListRow } from '@/shared/ui/list-row'

import { type RateGroup, type RateRow, readsInverted } from '../lib/rates'

/**
 * One group of «Курсы» (Q20): its followed codes, each with the rate in the base, the day change and a «⋯» to move
 * it up, down or away; a currency picker of the group's kind at the end adds one (rule 14).
 */
const props = defineProps<{ group: RateGroup; title: string; rows: RateRow[]; base: string; source: string }>()
const emit = defineEmits<{ add: [code: string]; remove: [code: string]; move: [code: string, step: number] }>()
const { t, locale } = useI18n()

const adding = ref('')
watch(adding, (code) => {
  if (!code) return
  emit('add', code)
  adding.value = ''
})

const nameOf = (code: string) => {
  const name = props.group === 'fiat' ? currencyName(code, locale.value) : ''
  return name ? `${code.toUpperCase()} · ${name}` : code.toUpperCase()
}
const changeClass = (pct: string | null) => {
  const value = Number(pct)
  if (pct === null || !Number.isFinite(value) || value === 0) return 'text-muted-foreground'
  return value > 0 ? 'text-success' : 'text-destructive'
}
const actionsOf = (index: number, code: string): UiAction[] => [
  { id: 'up', label: t('settingsRates.up'), icon: ArrowUp, disabled: index === 0, run: () => emit('move', code, -1) },
  { id: 'down', label: t('settingsRates.down'), icon: ArrowDown, disabled: index === props.rows.length - 1, run: () => emit('move', code, 1) },
  { id: 'remove', label: t('settingsRates.remove'), icon: Trash2, destructive: true, run: () => emit('remove', code) },
]
/** The add picker offers neither a followed code nor the base currency (Q48). */
const followed = computed(() => [...props.rows.map((row) => row.code), props.base])
const icon = computed(() => (props.group === 'fiat' ? Star : Coins))
</script>

<template>
  <section class="grid gap-1" :data-rates-group="props.group">
    <h3 class="text-base font-medium">{{ props.title }}</h3>
    <div class="flex flex-col divide-y divide-border">
    <div v-for="(row, index) in props.rows" :key="row.code" class="flex items-center gap-2" :data-rate-row="row.code">
      <ListRow :icon="icon" :title="nameOf(row.code)" class="min-w-0 flex-1">
        <template #subtitle>
          <template v-if="row.code === props.base">{{ t('settingsRates.isBase') }}</template>
          <template v-else-if="readsInverted(row)">
            {{ t('settingsRates.perBase', { base: props.base.toUpperCase() }) }}
            <Money :amount="row.perBase" :currency="row.code" :convert="false" />
          </template>
          <Money v-else-if="row.inBase" :amount="row.inBase" :currency="props.base" :convert="false" />
          <template v-else>{{ t('settingsRates.noRate') }}</template>
        </template>
        <template #value>
          <span :class="changeClass(row.changePct)" data-rate-change>
            {{ row.changePct === null ? '—' : formatPct(row.changePct, { signed: true, decimals: 1 }) }}
          </span>
        </template>
      </ListRow>
      <ActionMenu :actions="actionsOf(index, row.code)" :label="t('settingsRates.actions', { code: row.code.toUpperCase() })" />
    </div>
    <p v-if="!props.rows.length" class="py-3 text-sm text-muted-foreground">{{ t('settingsRates.empty') }}</p>
    <div class="grid gap-1 py-3">
      <CurrencyPicker
        v-model="adding"
        :kinds="[props.group]"
        :exclude="followed"
        :placeholder="t(`settingsRates.add.${props.group}`)"
        :data-rates-add="props.group"
      />
      <p class="text-xs text-muted-foreground">{{ props.source }}</p>
    </div>
    </div>
  </section>
</template>
