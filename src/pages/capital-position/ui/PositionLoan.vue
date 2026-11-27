<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { formatQuantity } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'

import { loanSide } from '../lib/position-breakdown'
import PositionCardHead from './PositionCardHead.vue'
import PositionField from './PositionField.vue'

/**
 * «Заём и обеспечение» (boards 384058, 1018650): what is supplied and what is owed, each with its coins, and what the
 * position is worth — the collateral minus the debt, which is what goes into the capital.
 */
const props = defineProps<{ position: CryptoPositionView }>()
const { t } = useI18n()

const collateral = computed(() => loanSide(props.position, 'in'))
const debt = computed(() => loanSide(props.position, 'out'))
const coins = (side: NonNullable<ReturnType<typeof loanSide>>) =>
  side.amounts.map((amount) => `${formatQuantity(amount.quantity, 4)} ${amount.symbol}`).join(', ')
</script>

<template>
  <Card flush class="overflow-hidden" data-position-loan>
    <PositionCardHead :title="t('positionScreen.loan.title')" />
    <div class="grid px-4 pb-3">
      <PositionField v-if="collateral" :label="t('positionScreen.loan.collateral')" data-loan="collateral">
        <template v-if="collateral.value !== null"><Money :amount="collateral.value" currency="USD" :decimals="0" /> · </template>
        {{ coins(collateral) }}
      </PositionField>
      <PositionField v-if="debt" :label="t('positionScreen.loan.debt')" data-loan="debt">
        <span class="text-destructive">
          <template v-if="debt.value !== null"><Money :amount="-debt.value" currency="USD" :decimals="0" /> · </template>
          {{ coins(debt) }}
        </span>
      </PositionField>
      <PositionField :label="t('positionScreen.value')" data-loan="value">
        <Money v-if="props.position.value_usd" :amount="props.position.value_usd" currency="USD" :decimals="0" />
        <template v-else>—</template>
      </PositionField>
      <p class="pt-3 text-xs text-muted-foreground">{{ t('positionScreen.loan.note') }}</p>
    </div>
  </Card>
</template>
