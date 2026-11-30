<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Info } from 'lucide-vue-next'

import { BasisSwitch } from '@/features/basis-switch'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { PageColumn } from '@/shared/ui/page-container'

import { useWhereView } from './model/use-where-view'
import WhereCategories from './ui/where/WhereCategories.vue'
import WhereHero from './ui/where/WhereHero.vue'
import WhereLines from './ui/where/WhereLines.vue'
import WhereMoved from './ui/where/WhereMoved.vue'

/**
 * «Куда делись» (board 450765, Budget — own transfers), from the month's summary: the income of the month and where it
 * went — spent, moved to own wallets, lent, lost — with the moves listed; a move between own wallets is not spending
 * and does not lower the limits. One reading column (owner, 27.11): hero → categories → lines → moves → the note.
 */
const { t } = useI18n()
const screen = useWhereView()
</script>

<template>
  <PageColumn data-money-where>
    <BasisSwitch />
    <WhereHero :screen="screen" />
    <WhereCategories :screen="screen" />
    <WhereLines :screen="screen" />
    <WhereMoved :screen="screen" />
    <Alert variant="muted" data-where-note>
      <Info />
      <AlertDescription class="text-foreground">{{ t('budgetWhere.note') }}</AlertDescription>
    </Alert>
  </PageColumn>
</template>
