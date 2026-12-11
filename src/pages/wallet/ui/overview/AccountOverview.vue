<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'

import { BalanceStepsCard, ExpectedAroundCard } from '@/widgets/expected-around'
import { NewSubAccountDialog, useSubAccountTemplates } from '@/features/subaccount-create'
import { isLooseDeposit, rentedFigureLabel, takesDepositTerms } from '@/entities/store'
import { useAreas } from '@/shared/lib/areas'
import { formatDayMonth, formatQuantity } from '@/shared/lib/format'
import { isEngineWallet } from '@/shared/lib/store-engine'
import { isGroupOnly } from '@/shared/lib/store-group'
import { storeIcon } from '@/shared/lib/store-icons'
import { storeColor } from '@/shared/lib/store-tint'
import { SectionState } from '@/shared/ui/section-state'

import { readingEquivalent } from '../../lib/account-reading'
import { balanceLine } from '../../lib/balance-line'
import { useAccount } from '../../model/use-account'
import { useCashBreakdown } from '../../model/use-cash-wallet'
import { usePropertyView } from '../../model/use-property-view'
import { walletLocation } from '../../lib/wallet-views'
import AccountActions from '../AccountActions.vue'
import AccountBalance from '../AccountBalance.vue'
import AccountOperations from '../AccountOperations.vue'
import BusinessBand from '../BusinessBand.vue'
import BusinessHoldCard from '../BusinessHoldCard.vue'
import CashCurrencies from '../CashCurrencies.vue'
import DepositCard from '../deposit/DepositCard.vue'
import PropertyUtilities from '../property/PropertyUtilities.vue'
import RentFigure from '../property/RentFigure.vue'
import VehicleCard from '../property/VehicleCard.vue'
import AccountSettings from '../settings/AccountSettings.vue'
import ArchivedNotice from '../ArchivedNotice.vue'
import AttachToBankNotice from '../deposit/AttachToBankNotice.vue'
import SubAccounts from '../SubAccounts.vue'

/**
 * The account's own view of its page (mockup «10 Accounts», «Account — Bank card»: boards 386151 desktop, 385143 phone):
 * the sum, the chips, «Проценты» of a savings account, deposit or ПДС (Q69), the sub-accounts, the latest operations and
 * the settings themselves in place of «О счёте» (Q68). One reading column on
 * a desktop and a phone alike (owner, 27.11; Q26), in the board's phone order. The account's note
 * («Цвет и заметка») is a quiet line under the title; no board draws it, so it leads the page. Cash shows its money
 * by currency in place of the sub-accounts.
 */
const { t } = useI18n()
const route = useRoute()
const id = computed(() => String(route.params.id ?? ''))
const { overview, months, reading, isProperty } = useAccount(id)

const data = computed(() => overview.data.value)
const store = computed(() => data.value?.store)
const line = computed(() => (store.value ? balanceLine(store.value, months.data.value ?? []) : null))
const areas = useAreas()
const templates = useSubAccountTemplates(store, computed(() => data.value?.can_add_child ?? false))
/** A new sub-account is the advanced level's; the ones the account has stay (D2). */
const canAddSub = computed(() => areas.on.value.advanced && templates.value.length > 0)
/** The business mark, its line, hold card and 1C statement are the «Бизнес» module's; the account itself stays (D2). */
const business = computed(() => Boolean(store.value?.business) && areas.on.value.business)
const subOpen = ref(false)
/** Cash is one wallet by currency: its rows replace the sub-accounts once there is more than one currency, or old pockets. */
const cash = useCashBreakdown(data)
const showCash = computed(
  () =>
    store.value?.kind === 'cash' &&
    (cash.value.held.length + cash.value.archived.length > 1 || (data.value?.children.length ?? 0) > 0),
)
const history = computed(() => walletLocation(id.value, 'history'))
/** Q72: an account in one currency of its own reads in it, the base equivalent under the figure. */
const currency = computed(() => reading.value?.currency ?? data.value?.base_currency ?? '')
const equivalent = computed(() => (reading.value ? readingEquivalent(reading.value) : null))
/** A property shows its kind, a car its mileage and service, a home its utilities (Q74, Q75). */
const property = usePropertyView(store)
/** A car's hero line (board «Account — Vehicle»): the mileage and the day it was read. */
const mileageLine = computed(() => {
  const car = store.value?.property?.car
  if (car?.mileage_km == null) return t('vehicleCard.noMileage')
  const km = `${formatQuantity(car.mileage_km, 0)} ${t('car.km')}`
  return car.mileage_at ? t('vehicleCard.mileageAt', { km, date: formatDayMonth(car.mileage_at) }) : km
})
const kind = computed(() => {
  const value = store.value
  if (!value) return ''
  if (value.sub_type) return t(`subType.${value.sub_type}`)
  // A loan names its kind («Ипотека», «Рассрочка»), not the generic «Кредит».
  if (value.liability) return t(`liabilityKind.${value.liability.kind}`)
  return t(`stores.kind.${value.kind}`)
})
</script>

<template>
  <SectionState
    :loading="overview.isPending.value || months.isPending.value"
    :error="overview.error.value"
    skeleton="report"
    @retry="overview.refetch()"
  >
    <!-- One reading column (owner, 27.11; Q26): balance → actions → interest → sub-accounts or cash → operations → settings. -->
    <div v-if="data && store" class="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-6" data-account-page>
      <ArchivedNotice v-if="store.archived" :store-id="store.id" />
      <p v-if="store.note.trim()" class="line-clamp-3 px-1 text-sm whitespace-pre-line text-muted-foreground lg:-mb-2" data-account-note>
        {{ store.note.trim() }}
      </p>
      <AccountBalance
        :label="property.label.value ?? `${store.name} · ${kind}`"
        :icon="property.icon.value ?? storeIcon(store)"
        :color="storeColor(store)"
        :amount="reading?.amount ?? data.subtree_base"
        :currency="currency"
        :equivalent="equivalent"
        :line="line"
        :figure-label="rentedFigureLabel(store, t)"
        :to="history"
      >
        <template v-if="rentedFigureLabel(store, t)" #figure><RentFigure :store="store" /></template>
        <template v-if="business" #badge>
          <BusinessBand part="badge" :amount="reading?.amount ?? data.subtree_base" :currency="currency" />
        </template>
        <BusinessBand v-if="business" part="line" :amount="reading?.amount ?? data.subtree_base" :currency="currency" />
        <p v-if="property.isCar.value" class="text-sm text-muted-foreground" data-vehicle-mileage>{{ mileageLine }}</p>
      </AccountBalance>
      <AccountActions
        v-if="!property.isCar.value && (!isGroupOnly(store) || canAddSub)"
        :store-id="store.id"
        :name="store.name"
        :currency="currency"
        :can-add-sub="canAddSub && (showCash || !data.children.length)"
        :group-only="isGroupOnly(store)"
        :engine="isEngineWallet(store)"
        :business="business"
        :property="isProperty"
        @add-sub="subOpen = true"
      />
      <BusinessHoldCard v-if="business" :amount="reading?.amount ?? data.subtree_base" :currency="currency" />
      <ExpectedAroundCard :store-ids="[store.id]" />
      <BalanceStepsCard :store-id="store.id" :balance="Number(reading?.amount ?? data.subtree_base)" :currency="currency" />
      <AttachToBankNotice v-if="isLooseDeposit(data)" :store="store" />
      <DepositCard v-if="takesDepositTerms(store)" :store="store" />
      <VehicleCard v-if="property.isCar.value" :store="store" />
      <PropertyUtilities v-if="property.isHome.value" :store-id="store.id" />
      <CashCurrencies v-if="showCash" :overview="data" :breakdown="cash" />
      <SubAccounts v-else-if="data.children.length" :overview="data" :can-add="canAddSub" @add="subOpen = true" />
      <AccountOperations :store-id="store.id" :property="isProperty" />
      <AccountSettings :overview="data" />
      <NewSubAccountDialog v-model:open="subOpen" :parent="store" :templates="templates" />
    </div>
  </SectionState>
</template>
