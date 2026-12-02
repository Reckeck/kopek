<script setup lang="ts">
import { computed, ref } from 'vue'
import { Info } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

import { useBusinessStores, useTaxSettings, useUpdateTaxSettings } from '@/features/tax-settings-edit'

import SettingsCard from '../parts/SettingsCard.vue'
import SettingsRow from '../parts/SettingsRow.vue'
import TaxAccountantCard from '../parts/TaxAccountantCard.vue'
import TaxRegimeCard from '../parts/TaxRegimeCard.vue'
import TaxReserveCard from '../parts/TaxReserveCard.vue'
import TaxSwitchCard from '../parts/TaxSwitchCard.vue'
import TaxYearCard from '../parts/TaxYearCard.vue'
import TaxPersonalDialog from '../sheets/TaxPersonalDialog.vue'
import TaxRatesDialog from '../sheets/TaxRatesDialog.vue'
import TaxRegimeDialog from '../sheets/TaxRegimeDialog.vue'
import TaxRequisitesDialog from '../sheets/TaxRequisitesDialog.vue'

/**
 * «Налоги и отчётность» (boards «Taxes setup — off / regime / USN 6 / self-employed / accountant only / personal»,
 * ADR 07): two blocks, both off by default. The business block turns on through the regime sheet; its rates are the
 * built-in ones until «Ставки и сроки» is saved. The personal block keeps what 3-НДФЛ and the foreign accounts
 * report need.
 */
const { t } = useI18n()
const query = useTaxSettings()
const update = useUpdateTaxSettings()
const businessStores = useBusinessStores()
const view = computed(() => query.data.value)
const regimeOpen = ref(false)
const ratesOpen = ref(false)
const personalOpen = ref(false)
const requisitesOpen = ref(false)

const business = computed(() => Boolean(view.value?.settings.enabled && view.value.settings.regime !== 'none'))
const PERSONAL_KEYS = ['deposits', 'crypto', 'deductions', 'foreign_accounts'] as const
const personalOn = computed(() => PERSONAL_KEYS.some((key) => view.value?.settings.personal[key]))
const personalList = computed(() => {
  const personal = view.value?.settings.personal
  const names = { deposits: 'deposits', crypto: 'crypto', deductions: 'deductions', foreign_accounts: 'foreign' }
  const on = PERSONAL_KEYS.filter((key) => personal?.[key]).map((key) => t(`taxSettings.personal.${names[key]}`))
  return on.join(', ')
})
const pending = computed(() => update.isPending.value)
const regime = computed(() => view.value?.settings.regime)
const estimates = computed(() => regime.value === 'usn_income' || regime.value === 'usn_income_expense')

function pick(next: TaxRegime) {
  update.mutate(
    { enabled: true, regime: next },
    {
      onSuccess: () => {
        regimeOpen.value = false
        if (next !== 'export_only') ratesOpen.value = true
      },
    },
  )
}
function turnOff() {
  update.mutate({ enabled: false }, { onSuccess: () => (regimeOpen.value = false) })
}
function setReserve(on: boolean) {
  const reserve = view.value?.settings.reserve
  if (reserve) update.mutate({ reserve: { ...reserve, enabled: on } })
}
function setPersonal(personal: PersonalTaxes) {
  update.mutate({ personal })
}
function personalSwitch() {
  const personal = view.value?.settings.personal
  if (personal) setPersonal({ ...personal, deposits: true, crypto: true, deductions: true, foreign_accounts: true })
}
</script>

<template>
  <div v-if="view" class="grid gap-4" data-tour="settings-taxes" data-settings-taxes>
    <p v-if="!business && !personalOn" class="text-sm text-muted-foreground">{{ t('taxSettings.intro') }}</p>
    <TaxSwitchCard
      v-if="!business"
      id="settings-tax-business"
      :title="t('taxSettings.business.title')"
      :label="t('taxSettings.business.switch')"
      :hint="t('taxSettings.business.switchHint')"
      :disabled="pending"
      data-settings-tax-business-off
      @on="regimeOpen = true"
    />
    <template v-else>
      <TaxRegimeCard
        :view="view"
        :business-stores="businessStores.map((store) => store.name)"
        @regime="regimeOpen = true"
        @rates="ratesOpen = true"
        @requisites="requisitesOpen = true"
      />
      <p v-if="regime === 'export_only'" class="flex gap-3 rounded-md bg-muted px-4 py-3 text-sm">
        <Info class="mt-0.5 size-4.5 shrink-0 text-muted-foreground" />
        {{ t('taxSettings.accountant.note') }}
      </p>
      <TaxAccountantCard v-if="regime === 'export_only'" />
      <TaxYearCard v-if="estimates" :view="view" @rates="ratesOpen = true" />
      <TaxReserveCard
        v-if="regime !== 'export_only'"
        :view="view"
        :pending="pending"
        @reserve="setReserve"
        @remind="(on) => update.mutate({ remind: on })"
        @rates="ratesOpen = true"
      />
      <template v-if="regime === 'npd'">
        <p class="flex gap-3 rounded-md bg-muted px-4 py-3 text-sm">
          <Info class="mt-0.5 size-4.5 shrink-0 text-muted-foreground" />
          {{ t('taxSettings.npd.note') }}
        </p>
        <p class="text-xs text-muted-foreground">{{ t('taxSettings.npd.footnote') }}</p>
      </template>
    </template>
    <TaxSwitchCard
      v-if="!personalOn"
      id="settings-tax-personal"
      :title="t('taxSettings.personal.title')"
      :label="t('taxSettings.personal.switch')"
      :hint="t('taxSettings.personal.switchHint')"
      :disabled="pending"
      @on="personalSwitch"
    />
    <SettingsCard v-else :title="t('taxSettings.personal.title')">
      <SettingsRow :label="t('taxSettings.personal.what')" :value="personalList" data-settings-tax-personal-row @click="personalOpen = true" />
      <SettingsRow
        v-if="view.settings.personal.crypto"
        :label="t('taxSettings.personal.method')"
        :value="t(`taxSettings.personal.method.${view.settings.personal.crypto_method}`)"
        data-settings-tax-method-row
        @click="personalOpen = true"
      />
    </SettingsCard>
    <p v-if="!business && !personalOn" class="flex gap-3 rounded-md bg-muted px-4 py-3 text-sm">
      <Info class="mt-0.5 size-4.5 shrink-0 text-muted-foreground" />
      {{ t('taxSettings.offNote') }}
    </p>
    <TaxRegimeDialog v-model:open="regimeOpen" :view="view" :pending="pending" @pick="pick" @off="turnOff" />
    <TaxRatesDialog v-model:open="ratesOpen" :view="view" />
    <TaxRequisitesDialog v-model:open="requisitesOpen" :view="view" />
    <TaxPersonalDialog v-model:open="personalOpen" :view="view" :pending="pending" @change="setPersonal" />
  </div>
</template>
