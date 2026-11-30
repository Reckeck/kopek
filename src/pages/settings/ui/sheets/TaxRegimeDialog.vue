<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import ChoiceList from '../parts/ChoiceList.vue'

/**
 * «Я веду деятельность как...» (board «Taxes setup — regime»): the regime, then «Дальше» saves it and, for a regime
 * with an estimate, opens «Ставки и сроки». The hints quote the year's (example) rates. «Не веду деятельность» turns
 * the block off; its data stay.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ view: TaxSettingsView; pending: boolean }>()
const emit = defineEmits<{ pick: [regime: TaxRegime]; off: [] }>()
const { t } = useI18n()

const REGIMES = ['npd', 'usn_income', 'usn_income_expense', 'export_only'] as const
const picked = ref<string>('usn_income')
watch(open, (now) => {
  if (now) picked.value = props.view.settings.regime === 'none' ? 'usn_income' : props.view.settings.regime
})
const choices = computed(() => {
  const values = props.view.values
  return REGIMES.map((regime) => ({
    value: regime,
    label: t(`taxSettings.regimeSheet.${regime}`),
    hint: t(`taxSettings.regimeSheet.${regime}Hint`, {
      individual: values.npd_individual_rate,
      company: values.npd_company_rate,
      rate: regime === 'usn_income_expense' ? values.usn_expense_rate : values.usn_income_rate,
    }),
  }))
})
</script>

<template>
  <Dialog v-model:open="open" :title="t('taxSettings.regimeSheet.title')" size="sheet" plain overlay="settings-tax-regime">
    <div class="grid gap-3" data-settings-tax-regime-sheet>
      <ChoiceList v-model="picked" name="tax-regime" :choices="choices" />
      <p class="text-xs text-muted-foreground">{{ t('taxSettings.regimeSheet.note') }}</p>
    </div>
    <template #footer>
      <Button :disabled="pending" data-tax-regime-next @click="emit('pick', picked as TaxRegime)">
        {{ t('taxSettings.regimeSheet.next') }}
      </Button>
      <Button v-if="view.settings.enabled" variant="outline" :disabled="pending" data-tax-regime-off @click="emit('off')">
        {{ t('taxSettings.regimeSheet.off') }}
      </Button>
    </template>
  </Dialog>
</template>
