<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Info } from 'lucide-vue-next'

import { Alert, AlertDescription } from '@/shared/ui/alert'

import { useWhereView } from './model/use-where-view'
import WhereCategories from './ui/where/WhereCategories.vue'
import WhereHero from './ui/where/WhereHero.vue'
import WhereLines from './ui/where/WhereLines.vue'
import WhereMoved from './ui/where/WhereMoved.vue'

/**
 * «Куда делись» (board 450765, Budget — own transfers), from the month's summary: the income of the month and where it
 * went — spent, moved to own wallets, lent, lost — with the moves listed; a move between own wallets is not spending
 * and does not lower the limits. The desktop puts the moves beside the rest.
 */
const { t } = useI18n()
const screen = useWhereView()
</script>

<template>
  <div class="grid grid-cols-1 items-start gap-4 md:grid-cols-2 md:gap-6" data-money-where>
    <div class="grid min-w-0 gap-4 md:gap-6">
      <WhereHero :screen="screen" />
      <WhereLines :screen="screen" />
    </div>
    <div class="grid min-w-0 gap-4 md:gap-6">
      <WhereCategories :screen="screen" />
      <WhereMoved :screen="screen" />
      <Alert variant="muted" data-where-note>
        <Info />
        <AlertDescription class="text-foreground">{{ t('budgetWhere.note') }}</AlertDescription>
      </Alert>
    </div>
  </div>
</template>
