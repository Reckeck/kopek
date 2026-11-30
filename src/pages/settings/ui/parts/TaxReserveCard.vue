<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { SwitchRow } from '@/shared/ui/switch-row'

import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/**
 * «Откладывать на налог» (boards «Taxes setup — USN 6», «self-employed»): the reserve from every business income and,
 * on УСН, the deadline reminders. «Сколько» opens «Ставки и сроки», where the percent is.
 */
const props = defineProps<{ view: TaxSettingsView; pending: boolean }>()
const emit = defineEmits<{ reserve: [on: boolean]; remind: [on: boolean]; rates: [] }>()
const { t } = useI18n()

const npd = computed(() => props.view.settings.regime === 'npd')
const reserve = computed(() => props.view.settings.reserve)
const hint = computed(() =>
  npd.value
    ? t('taxSettings.reserve.npdHint', {
        individual: props.view.values.npd_individual_rate,
        company: props.view.values.npd_company_rate,
      })
    : t('taxSettings.reserve.switchHint', { percent: reserve.value.percent }),
)
</script>

<template>
  <SettingsCard :title="t('taxSettings.reserve.title')" data-settings-tax-reserve>
    <div class="py-3">
      <SwitchRow
        id="settings-tax-reserve"
        plain
        :model-value="reserve.enabled"
        :disabled="pending"
        :label="t(npd ? 'taxSettings.reserve.npdSwitch' : 'taxSettings.reserve.switch')"
        :hint="hint"
        label-class="text-base font-medium"
        @update:model-value="(on: boolean) => emit('reserve', on)"
      />
    </div>
    <SettingsRow
      v-if="!npd"
      :label="t('taxSettings.reserve.amount')"
      :value="t('taxSettings.reserve.amountValue', { percent: reserve.percent })"
      @click="emit('rates')"
    />
    <div v-if="!npd" class="py-3">
      <SwitchRow
        id="settings-tax-remind"
        plain
        :model-value="view.settings.remind"
        :disabled="pending"
        :label="t('taxSettings.remind.switch')"
        :hint="t('taxSettings.remind.hint')"
        label-class="text-base font-medium"
        @update:model-value="(on: boolean) => emit('remind', on)"
      />
    </div>
  </SettingsCard>
</template>
