<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { Plus, TrendingUp } from 'lucide-vue-next'

import { NewAccountDialog, type NewAccountKind } from '@/features/account-create'
import { AttachToBankDialog } from '@/features/subaccount-create'
import { useCryptoModule } from '@/shared/lib/crypto-module'
import { useChartRange, useChartSpan } from '@/shared/lib/use-chart-span'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { PageColumn } from '@/shared/ui/page-container'
import { SectionState } from '@/shared/ui/section-state'

import { CAPITAL_RANGES } from '../../lib/capital-chart'
import { CAPITAL_CLASS_ORDER, CAPITAL_OPEN_KEYS, type CapitalClassKey, type CapitalOpenKey } from '../../lib/capital-classes'
import { useCapital } from '../../model/use-capital'
import { useCapitalAttention } from '../../model/use-capital-attention'
import AttentionCard from './AttentionCard.vue'
import BonusesLink from './BonusesLink.vue'
import CapitalHero from './CapitalHero.vue'
import ClassesCard from './ClassesCard.vue'
import OutsideCard from './OutsideCard.vue'

/**
 * «Капитал» as one focused page (owner, 27.11; Q37), one reading column: the capital with its change over the chart's
 * period and the chart; «Из чего состоит» — the classes, each opening in place to its accounts; «Требует внимания»
 * only when something does. «Добавить счёт» is the action of «Из чего состоит» (owner 07.12: next to the list it adds
 * to); a class's «+» opens «Новый счёт» on the kinds of that class.
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const range = useChartRange(CAPITAL_RANGES, 'year')
const { span } = useChartSpan()
const capital = useCapital(range)
const creating = ref(false)
/** The kinds of «Новый счёт» a class's «+» offers; a class without a flow of its own (crypto, business) has no «+». */
const CLASS_KINDS: Partial<Record<CapitalClassKey, NewAccountKind[]>> = {
  everyday: ['card', 'cash'],
  property: ['property'],
  invest: ['deposit'],
  debts: ['loan'],
}
const addable = Object.keys(CLASS_KINDS) as CapitalClassKey[]
const kinds = ref<NewAccountKind[] | undefined>()
function add(key: CapitalClassKey | null) {
  kinds.value = key ? CLASS_KINDS[key] : undefined
  creating.value = true
}
/** The coins and DeFi link is the crypto module's: hidden with it; crypto wallets stay ordinary accounts (Q17). */
const crypto = useCryptoModule()
const attention = useCapitalAttention(capital.roots, capital.currency, crypto.on)
/** «Перенести» of a deposit kept outside a bank (owner 07.12): the sheet opens over the page. */
const attaching = ref<{ id: string; name: string; currency: string | undefined } | null>(null)
const attachOpen = ref(false)
function attach(store: { id: string; name: string; currency: string | undefined }) {
  attaching.value = store
  attachOpen.value = true
}

/**
 * The opened classes live in the URL (`?open=crypto,property`), so Back from an account finds them open. Without the
 * parameter every class is open (owner, 29.11: «Из чего состоит» opens by default) and the archive is closed; all
 * closed is `?open=none`.
 */
const opened = computed<CapitalOpenKey[]>({
  get: () => {
    const raw = route.query.open
    if (typeof raw !== 'string') return [...CAPITAL_CLASS_ORDER]
    const keys = raw.split(',')
    return CAPITAL_OPEN_KEYS.filter((key) => keys.includes(key))
  },
  set: (keys) => {
    const byDefault = CAPITAL_CLASS_ORDER.every((key) => keys.includes(key)) && !keys.includes('archive')
    const open = byDefault ? undefined : keys.length ? keys.join(',') : 'none'
    void router.replace({ query: { ...route.query, open } })
  },
})
const cryptoLink = computed(() =>
  crypto.on.value ? { coins: capital.coins.value, positions: capital.openPositions.value.length } : null,
)
</script>

<template>
  <PageColumn data-capital>
    <SectionState :loading="capital.loading.value" :error="capital.error.value" skeleton="report" @retry="capital.retry()">
      <EmptyState
        v-if="capital.empty.value"
        class="mt-16 border-transparent bg-transparent"
        :icon="TrendingUp"
        :title="t('capitalScreen.empty.title')"
        :description="t('capitalScreen.empty.description')"
        data-capital-empty
      >
        <Button data-tour="capital-add" data-new-account @click="add(null)"><Plus class="size-4" />{{ t('capitalScreen.empty.add') }}</Button>
      </EmptyState>
      <div v-else class="grid min-w-0 gap-4 lg:gap-6">
        <CapitalHero
          v-model:range="range"
          v-model:span="span"
          :total="capital.total.value"
          :change="capital.change.value"
          :months="capital.months.value"
          :marks="capital.marks.value"
          :currency="capital.currency.value"
          :at="{ date: capital.at.date.value, today: capital.at.today.value, live: capital.at.live.value }"
          @pick-at="capital.at.pick"
          @reset-at="capital.at.reset"
        />
        <ClassesCard
          v-model:opened="opened"
          :classes="capital.classes.value"
          :changes="capital.changes.value"
          :crypto="cryptoLink"
          :currency="capital.currency.value"
          :transit="{ total: capital.inTransit.value.total, lines: capital.transit.own.value }"
          :archive="capital.archive.value"
          :addable="addable"
          @add="add"
        />
        <BonusesLink v-if="capital.programmes.value" :count="capital.programmes.value" />
        <OutsideCard
          v-if="capital.at.live.value && capital.transit.outside.value.length"
          :lines="capital.transit.outside.value"
          :total="capital.transit.outsideTotal.value"
          :currency="capital.transit.currency.value"
        />
        <AttentionCard v-if="attention.length" :items="attention" @attach="attach" />
      </div>
    </SectionState>
    <NewAccountDialog v-model:open="creating" :kinds="kinds" />
    <AttachToBankDialog v-if="attaching" v-model:open="attachOpen" :store="attaching" />
  </PageColumn>
</template>
