<script setup lang="ts">
import { computed } from 'vue'
import { ArrowDownLeft, ArrowLeftRight, Tag } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'

import { useTaxSettings } from '@/features/tax-settings-edit'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'

import SettingsRow from './SettingsRow.vue'

/**
 * «Счёт · подробнее» (board «Account — mark as business»), shown once an account is made business: the regime and
 * the documents' account (both set in «Налоги и отчётность»), where the reserve is kept, and what changes.
 */
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const taxes = useTaxSettings()
const settings = computed(() => taxes.data.value?.settings)
const regime = computed(() => (settings.value ? t(`taxSettings.regime.${settings.value.regime}`) : ''))
const account = computed(() => {
  const number = settings.value?.requisites.bank.account.replace(/\s/g, '') ?? ''
  return number.length > 9 ? t('businessAccount.requisitesValue', { account: `${number.slice(0, 5)}…${number.slice(-4)}` }) : t('taxSettings.requisitesEmpty')
})
const reserve = computed(() => t(settings.value?.reserve.enabled ? 'businessAccount.reserveHere' : 'businessAccount.reserveOff'))
const router = useRouter()
function toTaxes() {
  open.value = false
  void router.push({ name: 'settings', query: { section: 'taxes' } })
}
const CHANGES = [
  { icon: Tag, key: 'businessAccount.changeChip' },
  { icon: ArrowDownLeft, key: 'businessAccount.changeIncome' },
  { icon: ArrowLeftRight, key: 'businessAccount.changeWithdraw' },
]
</script>

<template>
  <Dialog v-model:open="open" :title="t('businessAccount.sheetTitle')" size="sheet" plain overlay="account-business">
    <div class="grid gap-3" data-account-business-sheet>
      <div class="flex flex-col divide-y divide-border">
        <SettingsRow :label="t('businessAccount.regime')" :value="regime" @click="toTaxes" />
        <SettingsRow :label="t('businessAccount.requisites')" :value="account" @click="toTaxes" />
        <SettingsRow :label="t('businessAccount.reserve')" :value="reserve" @click="toTaxes" />
      </div>
      <p class="text-sm font-medium text-muted-foreground">{{ t('businessAccount.changes') }}</p>
      <p v-for="change in CHANGES" :key="change.key" class="flex gap-3 text-sm text-muted-foreground">
        <component :is="change.icon" class="mt-0.5 size-4.5 shrink-0" />
        {{ t(change.key) }}
      </p>
    </div>
    <template #footer>
      <Button data-account-business-done @click="open = false">{{ t('businessAccount.done') }}</Button>
    </template>
  </Dialog>
</template>
