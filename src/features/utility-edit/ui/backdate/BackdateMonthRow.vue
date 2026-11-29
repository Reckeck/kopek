<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatMonthKey } from '@/shared/lib/format'
import { Input } from '@/shared/ui/input'

import { type BackdateRow, SINGLE_ZONE } from '../../lib/backdate-rows'
import { fieldOf } from '../../model/use-backdate-utility'

/** A month of «За прошлые месяцы…»: its name, then the reading (a field per zone) or the amount; a paid month is read-only. */
const props = defineProps<{ row: BackdateRow; zones: string[]; metered: boolean; unit: string; currency: string; error: (field: string) => string | undefined }>()
const { t } = useI18n()
const fields = computed(() =>
  props.metered
    ? props.zones.map((zone) => ({ key: fieldOf(props.row.period, zone), zone, label: zone === SINGLE_ZONE ? props.unit : zone }))
    : [{ key: fieldOf(props.row.period), zone: null, label: props.currency.toUpperCase() }],
)
const messages = computed(() => fields.value.map((field) => props.error(field.key)).filter(Boolean))
</script>

<template>
  <div class="grid border-b border-border py-1.5" :data-invalid="messages.length ? '' : undefined" :data-backdate-month="props.row.period">
    <div class="flex min-h-11 items-center gap-3">
      <span class="grid shrink-0 text-body text-muted-foreground">
        {{ formatMonthKey(props.row.period) }}
        <span v-if="props.row.paid" class="text-xs text-success" data-backdate-paid>{{ t('utilityBackdate.paid') }}</span>
      </span>
      <div class="ms-auto flex min-w-0 items-center justify-end gap-1.5">
        <template v-for="field in fields" :key="field.key">
          <Input
            v-if="field.zone !== null"
            v-model="props.row.readings[field.zone]"
            :aria-label="`${formatMonthKey(props.row.period)} · ${field.label}`"
            :placeholder="field.label"
            :disabled="props.row.paid"
            inputmode="decimal"
            class="h-9 w-24 text-right md:w-28"
            :data-backdate-field="field.key"
          />
          <Input
            v-else
            v-model="props.row.amount"
            :aria-label="`${formatMonthKey(props.row.period)} · ${field.label}`"
            :placeholder="field.label"
            :disabled="props.row.paid"
            inputmode="decimal"
            class="h-9 w-24 text-right md:w-28"
            :data-backdate-field="field.key"
          />
        </template>
      </div>
    </div>
    <p v-for="message in messages" :key="message" class="pb-1 text-right text-xs text-destructive" role="alert">{{ message }}</p>
  </div>
</template>
