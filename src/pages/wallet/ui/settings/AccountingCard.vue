<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { useSetStoreBusiness, useTaxSummary } from '@/features/tax-settings-edit'
import { accountGroupOf } from '@/entities/store'
import { useAreas } from '@/shared/lib/areas'
import { SwitchRow } from '@/shared/ui/switch-row'

import { accountFacts, accountFactsSplit } from '../../lib/account-facts'
import AssetClassRows from './AssetClassRows.vue'
import BusinessAccountDialog from './BusinessAccountDialog.vue'
import OwnBalanceSwitch from './OwnBalanceSwitch.vue'
import SettingsCard from './SettingsCard.vue'

/**
 * «Учёт» of board 1025421: where the account counts. Its automations have a card of their own below (Q103). The vault
 * keeps no switch for «Можно потратить», Home and the capital: the group decides them, so one caption line says what
 * it implies (owner 07.12 — no control that cannot be flipped). The card is drawn only while something in it can be
 * changed: the business switch, the wallet's basket, the parent's own balance.
 */
const props = defineProps<{ store: Store; overview?: StoreOverview }>()
const { t } = useI18n()

const group = computed(() => {
  const key = accountGroupOf(props.store)
  return key === 'crypto' || key === 'property' ? t(`accountsScreen.group.${key}`) : t(`purpose.${props.store.purpose}`)
})
const caption = computed(() => {
  const { counted, left } = accountFactsSplit(accountFacts(props.store))
  const names = (keys: readonly string[]) => keys.map((key) => t(`accountSettings.counts.${key}`)).join(', ')
  const parts = [
    counted.length ? t('accountSettings.counts.in', { list: names(counted) }) : '',
    left.length ? t('accountSettings.counts.out', { list: names(left) }) : '',
  ].filter(Boolean)
  return t('accountSettings.counts.byGroup', { group: group.value, facts: parts.join('; ') })
})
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
const classRows = computed(() => !['liability', 'loyalty'].includes(props.store.kind))
const shown = computed(() => businessShown.value || classRows.value || ownSwitch.value)
</script>

<template>
  <SettingsCard v-if="shown" :title="t('accountSettings.accounting')" data-tour="account-settings-accounting">
    <p class="pt-1 pb-3 text-sm text-muted-foreground" data-accounting-caption>{{ caption }}</p>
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
    <AssetClassRows v-if="classRows" :store="props.store" />
    <OwnBalanceSwitch v-if="ownSwitch && props.overview" :overview="props.overview" />
    <BusinessAccountDialog v-model:open="sheetOpen" />
  </SettingsCard>
</template>
