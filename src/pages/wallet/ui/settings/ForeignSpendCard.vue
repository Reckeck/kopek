<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { ForeignSpendDialog } from '@/features/foreign-spend-edit'
import { foreignSpendOf } from '@/features/transaction-create'
import { useHasConversions } from '@/shared/api/conversion-queries'
import { useStoreTree } from '@/shared/api/queries'
import { conversionLocation } from '@/shared/lib/conversion-link'
import { formatQuantity } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'

import SettingsCard from './SettingsCard.vue'
import SettingsRow from './SettingsRow.vue'

/**
 * «Оплата в другой валюте» of a bank account, exchange or wallet (card-fx D4): the currency Quick add opens in and the
 * card's conversion fee. A sub-account shows what it inherits from its parent until it has a setting of its own.
 * With a payment in another currency in the vault, a link leads to the report of this account.
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const tree = useStoreTree()
const conversions = useHasConversions()
const open = ref(false)

const own = computed(() => props.store.foreign_spend ?? null)
const setting = computed(() => foreignSpendOf(tree.data.value, props.store.id))
const inherited = computed(() => !own.value && Boolean(setting.value))
const currency = computed(() => setting.value?.currency?.toUpperCase() || t('foreignSpend.ownCurrency'))
const fee = computed(() => (setting.value?.fee_percent ? `${formatQuantity(setting.value.fee_percent, 2)} %` : t('accountSettings.none')))
</script>

<template>
  <SettingsCard :title="t('foreignSpend.card')" data-account-foreign-spend data-tour="foreign-spend">
    <template v-if="conversions.data.value" #action>
      <Button as-child variant="outline" size="sm" class="shrink-0" data-foreign-spend-report>
        <RouterLink :to="conversionLocation({ account: props.store.id })">{{ t('conversion.accountLink') }}</RouterLink>
      </Button>
    </template>
    <div v-if="!setting" class="grid gap-3 py-3" data-foreign-spend-empty>
      <p class="text-sm text-muted-foreground">{{ t('foreignSpend.empty') }}</p>
      <Button variant="outline" class="justify-self-start" data-foreign-spend-add @click="open = true">{{ t('foreignSpend.add') }}</Button>
    </div>
    <template v-else>
      <p v-if="inherited" class="py-2 text-xs text-muted-foreground" data-foreign-spend-inherited>{{ t('foreignSpend.inherited') }}</p>
      <SettingsRow :label="t('foreignSpend.currency')" :value="currency" data-foreign-spend-currency @click="open = true" />
      <SettingsRow :label="t('foreignSpend.fee')" :value="fee" data-foreign-spend-fee @click="open = true" />
    </template>
    <ForeignSpendDialog v-model:open="open" :store-id="props.store.id" :setting="setting" :own="own" />
  </SettingsCard>
</template>
