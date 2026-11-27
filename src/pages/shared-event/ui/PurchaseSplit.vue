<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Checkbox } from '@/shared/ui/checkbox'
import { Input } from '@/shared/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import type { PurchaseForm, SplitMode } from '../model/use-purchase-form'
import type { SharedEventData } from '../model/use-shared-event'

/**
 * How a purchase is shared (board 850764): «Поровну / Этим людям / По штукам», then everyone with their part of the sum
 * (rows 69 with a rule, name 16, part 14) — a check per person for «Этим людям», a count for «По штукам».
 */
const props = defineProps<{ form: PurchaseForm; data: SharedEventData; error?: string }>()
const { t } = useI18n()

const MODES: SplitMode[] = ['equal', 'some', 'units']
/** One row per person: the name and their part of the sum. */
const rows = computed(() =>
  props.form.people.value.map((id, index) => ({ id, name: props.data.nameOf(id), part: props.form.preview.value[index] ?? 0 })),
)
const setMode = (value: unknown) => {
  if (typeof value === 'string' && value) props.form.mode.value = value as SplitMode
}
</script>

<template>
  <div class="grid gap-1" :data-invalid="props.error ? '' : undefined" data-purchase-split>
    <ToggleGroup
      type="single"
      variant="segmented"
      :spacing="1"
      class="grid h-11 w-full grid-cols-3 rounded-xl"
      :model-value="props.form.mode.value"
      @update:model-value="setMode"
    >
      <ToggleGroupItem v-for="mode in MODES" :key="mode" :value="mode" class="h-9 rounded-lg text-sm font-medium" :data-split-mode="mode">
        {{ t(`eventScreen.purchase.mode.${mode}`) }}
      </ToggleGroupItem>
    </ToggleGroup>
    <div class="divide-y divide-border border-b border-border">
      <div v-for="row in rows" :key="row.id" class="flex min-h-17 items-center gap-3 py-2" :data-split-person="row.id">
        <div class="min-w-0 flex-1">
          <p class="truncate text-base font-medium">{{ row.name }}</p>
          <p class="text-sm text-muted-foreground tabular-nums">
            <Money v-if="row.part" :amount="row.part" :currency="props.data.currency.value" :decimals="0" />
            <template v-else>—</template>
          </p>
        </div>
        <Checkbox
          v-if="props.form.mode.value === 'some'"
          :model-value="props.form.picked.value.includes(row.id)"
          :aria-label="row.name"
          @update:model-value="props.form.toggle(row.id, $event === true)"
        />
        <Input
          v-else-if="props.form.mode.value === 'units'"
          v-model="props.form.units.value[row.id]"
          inputmode="decimal"
          class="w-20 text-right tabular-nums"
          placeholder="0"
          :aria-label="t('eventScreen.purchase.units', { name: row.name })"
        />
      </div>
    </div>
    <p v-if="props.error" class="text-sm text-destructive">{{ props.error }}</p>
  </div>
</template>
