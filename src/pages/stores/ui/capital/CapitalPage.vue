<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { TrendingUp } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { NewAccountDialog } from '@/features/account-create'
import { useCryptoModule } from '@/shared/lib/crypto-module'
import { useChartRange, useChartSpan } from '@/shared/lib/use-chart-span'
import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'
import { SectionState } from '@/shared/ui/section-state'

import { CAPITAL_RANGES } from '../../lib/capital-chart'
import { cryptoAssets } from '../../lib/capital-shares'
import { useCapital } from '../../model/use-capital'
import { useCryptoChanges } from '../../model/use-crypto-changes'
import AccountsCard from './AccountsCard.vue'
import CapitalHero from './CapitalHero.vue'
import CardHead from './CardHead.vue'
import CardLink from './CardLink.vue'
import CryptoAssetsCard from './CryptoAssetsCard.vue'
import DefiCard from './DefiCard.vue'

/**
 * «Капитал» (boards 441287 phone, 441799 desktop, empty 400779 / 1047668): the capital card with its chart and
 * allocation, then the accounts by group. A desktop adds the crypto coins and the DeFi positions on the right.
 */
const { t } = useI18n()
const isPhone = useIsPhone()
const range = useChartRange(CAPITAL_RANGES, 'year')
const { span } = useChartSpan()
const capital = useCapital(range)
const changes = useCryptoChanges()
const creating = ref(false)
/** The coins and DeFi cards are the crypto module's: hidden with it; crypto wallets stay ordinary accounts (Q17). */
const crypto = useCryptoModule()

const coins = computed(() => cryptoAssets(capital.crypto.value?.nodes ?? []).slice(0, 3))
</script>

<template>
  <div>
    <SectionState :loading="capital.loading.value" :error="capital.error.value" skeleton="report" @retry="capital.retry()">
      <EmptyState
        v-if="capital.empty.value"
        class="mt-24 border-transparent bg-transparent"
        :icon="TrendingUp"
        :title="t('capitalScreen.empty.title')"
        :description="t('capitalScreen.empty.description')"
        data-capital-empty
      >
        <Button variant="outline" data-new-account @click="creating = true">{{ t('newAccount.title') }}</Button>
      </EmptyState>
      <div v-else :class="['grid items-start gap-4 lg:gap-6', crypto.on.value && 'lg:grid-cols-[minmax(0,1fr)_420px]']" data-capital>
        <div class="grid min-w-0 gap-4 lg:gap-6">
          <CapitalHero
            v-model:range="range"
            v-model:span="span"
            :total="capital.total.value"
            :change="capital.change.value"
            :months="capital.months.value"
            :marks="capital.marks.value"
            :shares="capital.shares.value"
            :currency="capital.currency.value"
          />
          <AccountsCard
            :groups="capital.groups.value"
            :positions="crypto.on.value ? capital.openPositions.value.length : 0"
            :crypto-module="crypto.on.value"
            :currency="capital.currency.value"
            @add="creating = true"
          />
        </div>
        <div v-if="!isPhone && crypto.on.value" class="grid min-w-0 gap-6">
          <CryptoAssetsCard v-if="coins.length" :items="coins" :changes="changes" :currency="capital.currency.value">
            <template #head>
              <CardHead>
                <template #title>
                  {{ t('accountsScreen.group.crypto') }} ·
                  <Money :amount="capital.crypto.value?.total ?? 0" :currency="capital.currency.value" :decimals="0" />
                </template>
                <template #action><CardLink :to="{ name: 'capital-crypto' }">{{ t('capitalScreen.crypto.more') }}</CardLink></template>
              </CardHead>
            </template>
          </CryptoAssetsCard>
          <DefiCard :positions="capital.openPositions.value" />
        </div>
      </div>
    </SectionState>
    <NewAccountDialog v-model:open="creating" />
  </div>
</template>
