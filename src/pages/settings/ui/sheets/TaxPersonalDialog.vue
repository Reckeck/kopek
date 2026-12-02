<script setup lang="ts">
import { computed } from 'vue'
import { Info } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

import { formatDayMonth } from '@/shared/lib/format'
import { Dialog } from '@/shared/ui/dialog'
import { Label } from '@/shared/ui/label'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group'
import { SwitchRow } from '@/shared/ui/switch-row'

import { taxDateIso } from '../../lib/tax-dates'

/**
 * «Личные налоги» (board «Taxes setup — personal»): what to keep for 3-НДФЛ and the foreign accounts report, and the
 * cost method of the crypto result (owner, 2026-12-02: FIFO or average cost); each switch and the method save at once.
 * The broker's switch waits for its data (no broker reports yet).
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ view: TaxSettingsView; pending: boolean }>()
const emit = defineEmits<{ change: [personal: PersonalTaxes] }>()
const { t } = useI18n()

const personal = computed(() => props.view.settings.personal)
const foreignDue = computed(() => formatDayMonth(taxDateIso(props.view.values.foreign_report_due, props.view.year)))
const METHODS: CryptoMethod[] = ['fifo', 'average_cost']
const rows = computed(() => [
  { key: 'deposits', label: 'taxSettings.personalSheet.deposits', hint: t('taxSettings.personalSheet.depositsHint') },
  { key: 'crypto', label: 'taxSettings.personalSheet.crypto', hint: t('taxSettings.personalSheet.cryptoHint') },
  {
    key: 'foreign_accounts',
    label: 'taxSettings.personalSheet.foreign',
    hint: t('taxSettings.personalSheet.foreignHint', { date: foreignDue.value }),
  },
  { key: 'deductions', label: 'taxSettings.personalSheet.deductions', hint: t('taxSettings.personalSheet.deductionsHint') },
] as const)
</script>

<template>
  <Dialog v-model:open="open" :title="t('taxSettings.personal.title')" size="sheet" plain overlay="settings-tax-personal">
    <div class="grid gap-4" data-settings-tax-personal>
      <div class="flex flex-col divide-y divide-border">
        <div v-for="row in rows" :key="row.key" class="py-3">
          <SwitchRow
            :id="`tax-personal-${row.key}`"
            plain
            :model-value="personal[row.key]"
            :disabled="pending"
            :label="t(row.label)"
            :hint="row.hint"
            label-class="text-base font-medium"
            @update:model-value="(on: boolean) => emit('change', { ...personal, [row.key]: on })"
          />
        </div>
      </div>
      <div v-if="personal.crypto" class="grid gap-1" data-settings-tax-method>
        <p class="text-base font-medium">{{ t('taxSettings.personalSheet.method') }}</p>
        <RadioGroup
          :model-value="personal.crypto_method"
          class="grid gap-0"
          :aria-label="t('taxSettings.personalSheet.method')"
          :disabled="pending"
          @update:model-value="(next) => emit('change', { ...personal, crypto_method: next as CryptoMethod })"
        >
          <Label
            v-for="method in METHODS"
            :key="method"
            :for="`tax-method-${method}`"
            class="flex min-h-12 cursor-pointer items-center justify-between gap-3 border-b border-border py-2.5 last:border-b-0"
          >
            <span class="grid gap-0.5">
              <span class="text-base font-medium">{{ t(`taxSettings.personalSheet.method.${method}`) }}</span>
              <span class="text-sm font-normal text-muted-foreground">{{ t(`taxSettings.personalSheet.method.${method}Hint`) }}</span>
            </span>
            <RadioGroupItem :id="`tax-method-${method}`" :value="method" class="size-6" :data-tax-method="method" />
          </Label>
        </RadioGroup>
        <p v-if="personal.crypto_method === 'average_cost'" class="rounded-md bg-muted px-4 py-3 text-sm" data-settings-tax-average-warning>
          {{ t('taxSettings.personalSheet.averageWarning') }}
        </p>
        <p class="text-xs text-muted-foreground">{{ t('taxSettings.personalSheet.methodNote') }}</p>
      </div>
      <p class="flex gap-3 rounded-md bg-muted px-4 py-3 text-sm">
        <Info class="mt-0.5 size-4.5 shrink-0 text-muted-foreground" />
        {{ t('taxSettings.personalSheet.note') }}
      </p>
      <p class="text-xs text-muted-foreground">{{ t('taxSettings.personalSheet.footnote') }}</p>
    </div>
  </Dialog>
</template>
