<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { Skeleton } from '@/shared/ui/skeleton'

import { debtSide } from '../lib/people-balances'
import type { ContactDebt } from '../model/use-contact-debt'
import DebtChart from './DebtChart.vue'
import DebtMarkers from './DebtMarkers.vue'

/**
 * The debt box (boards 858478, 1013767, the panel of 848546): who owes whom and how much, what it is made of, the
 * month as steps with numbered operations (`chart`), «Записать возврат» and «Напомнить». Green when they owe me,
 * red when I owe them. Only what they owe me is reminded of. The board's «Олег должен вам» needs the person's gender: it reads «Олег · вам должны».
 * «Записать возврат» opens Settle debt (board 849569); with nothing owed there is nothing to return, and the button
 * records a new debt instead (Debt, board 849307 — the boards draw no other way to it).
 */
const props = defineProps<{ debt: ContactDebt; chart?: boolean }>()
const emit = defineEmits<{ remind: []; settle: []; lend: [] }>()
const { t } = useI18n()

const side = computed(() => debtSide(props.debt.net.value))
const TINT = { owesMe: 'bg-success-soft', iOwe: 'bg-destructive-soft', settled: 'bg-muted' } as const
const name = computed(() => props.debt.contact.value?.name ?? '')
</script>

<template>
  <section class="grid min-w-0 gap-3 rounded-xl p-5" :class="TINT[side]" data-tour="contact-debt" data-contact-hero>
    <div class="grid min-w-0 gap-0.5">
      <p class="truncate text-sm text-muted-foreground">{{ t(`peopleScreen.hero.${side}`, { name }) }}</p>
      <p class="figure truncate">
        <Skeleton v-if="props.debt.pending.value" class="my-1 h-6.5 w-32" />
        <Money v-else :amount="Math.abs(props.debt.net.value)" :currency="props.debt.currency.value" :decimals="0" />
      </p>
      <p class="truncate text-sm font-medium text-muted-foreground" data-contact-parts>
        <template v-if="props.debt.parts.value.length">
          <template v-for="(part, index) in props.debt.parts.value" :key="index">
            <template v-if="index"> + </template>
            <Money :amount="part.amount" :currency="part.currency" :decimals="0" />
            {{ part.kind === 'loan' ? t('peopleScreen.part.loan') : t('peopleScreen.part.event', { title: part.title }) }}
          </template>
        </template>
        <template v-else>&nbsp;</template>
      </p>
    </div>
    <template v-if="props.chart">
      <DebtChart :debt="props.debt" />
      <DebtMarkers :debt="props.debt" />
    </template>
    <div class="flex gap-2">
      <Button class="h-11 flex-1 text-base" data-contact-return @click="side === 'settled' ? emit('lend') : emit('settle')">
        {{ t(side === 'settled' ? 'peopleScreen.recordDebt' : 'peopleScreen.recordReturn') }}
      </Button>
      <Button variant="outline" class="h-11 bg-card px-4 text-base" data-contact-remind :disabled="side !== 'owesMe'" @click="emit('remind')">
        {{ t('peopleScreen.remind') }}
      </Button>
    </div>
  </section>
</template>
