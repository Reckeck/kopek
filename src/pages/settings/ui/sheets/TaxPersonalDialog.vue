<script setup lang="ts">
import { computed } from 'vue'
import { Info } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

import { formatDayMonth } from '@/shared/lib/format'
import { Dialog } from '@/shared/ui/dialog'
import { SwitchRow } from '@/shared/ui/switch-row'

import { taxDateIso } from '../../lib/tax-dates'

/**
 * «Личные налоги» (board «Taxes setup — personal»): what to keep for 3-НДФЛ and the foreign accounts report; each
 * switch saves at once. The broker's switch waits for its data (no broker reports yet).
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ view: TaxSettingsView; pending: boolean }>()
const emit = defineEmits<{ change: [personal: PersonalTaxes] }>()
const { t } = useI18n()

const personal = computed(() => props.view.settings.personal)
const foreignDue = computed(() => formatDayMonth(taxDateIso(props.view.values.foreign_report_due, props.view.year)))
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
      <p class="flex gap-3 rounded-md bg-muted px-4 py-3 text-sm">
        <Info class="mt-0.5 size-4.5 shrink-0 text-muted-foreground" />
        {{ t('taxSettings.personalSheet.note') }}
      </p>
      <p class="text-xs text-muted-foreground">{{ t('taxSettings.personalSheet.footnote') }}</p>
    </div>
  </Dialog>
</template>
