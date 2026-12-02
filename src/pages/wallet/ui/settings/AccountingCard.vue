<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useSetStoreBusiness, useTaxSummary } from '@/features/tax-settings-edit'
import { useAreas } from '@/shared/lib/areas'
import { Switch } from '@/shared/ui/switch'
import { SwitchRow } from '@/shared/ui/switch-row'

import { accountFacts } from '../../lib/account-facts'
import AssetClassRows from './AssetClassRows.vue'
import BusinessAccountDialog from './BusinessAccountDialog.vue'
import OwnBalanceSwitch from './OwnBalanceSwitch.vue'
import SettingsCard from './SettingsCard.vue'

/**
 * «Учёт» of board 1025421: where the account counts. Its automations have a card of their own below (Q103). The vault keeps no switch
 * of its own for these yet, so each shows what the group already implies and cannot be flipped here.
 */
const props = defineProps<{ store: Store; overview?: StoreOverview }>()
const { t } = useI18n()

const facts = computed(() => accountFacts(props.store))
const switches = computed(() => [
  { key: 'leftToday', on: facts.value.leftToday },
  { key: 'home', on: facts.value.home },
  { key: 'capital', on: facts.value.capital },
])
/** «Деловой счёт» (v35-q1): offered while the «Бизнес» module and the business taxes block are on, or to turn an account back. */
const taxes = useTaxSummary()
const areas = useAreas()
const setBusiness = useSetStoreBusiness()
const businessShown = computed(() => props.store.kind !== 'liability' && areas.on.value.business && (taxes.on.value || Boolean(props.store.business)))
const sheetOpen = ref(false)
function toggleBusiness(on: boolean) {
  setBusiness.mutate({ id: props.store.id, business: on }, {
      onSuccess: () => {
        if (on) sheetOpen.value = true
      },
    })
}
const ownSwitch = computed(() => Boolean(props.overview && (props.overview.children.length || props.store.group_only)))
</script>

<template>
  <SettingsCard :title="t('accountSettings.accounting')" data-tour="account-settings-accounting">
    <div v-if="businessShown" class="py-3">
      <SwitchRow
        id="account-business"
        plain
        :model-value="Boolean(props.store.business)"
        :disabled="setBusiness.isPending.value"
        :label="t('businessAccount.switch')"
        :hint="t('businessAccount.switchHint')"
        label-class="text-base font-medium"
        data-account-business
        @update:model-value="toggleBusiness"
      />
    </div>
    <AssetClassRows v-if="!['liability', 'loyalty'].includes(props.store.kind)" :store="props.store" />
    <OwnBalanceSwitch v-if="ownSwitch && props.overview" :overview="props.overview" />
    <div
      v-for="entry in switches"
      :key="entry.key"
      class="flex items-center justify-between gap-3 py-3"
    >
      <label :for="`account-${entry.key}`" class="truncate text-base font-medium">{{ t(`accountSettings.${entry.key}`) }}</label>
      <Switch
        :id="`account-${entry.key}`"
        :model-value="entry.on"
        disabled
        class="disabled:cursor-default disabled:opacity-100"
      />
    </div>
    <BusinessAccountDialog v-model:open="sheetOpen" />
  </SettingsCard>
</template>
