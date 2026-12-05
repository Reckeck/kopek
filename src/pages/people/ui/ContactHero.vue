<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { formatChartSpan, spanDelta, spanIndexes, spanOperations } from '@/shared/lib/chart-span'
import { useChartSpan } from '@/shared/lib/use-chart-span'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'
import { ChartSpanHead, ChartSpanLink } from '@/shared/ui/chart-span'
import { Skeleton } from '@/shared/ui/skeleton'

import { debtSide } from '../lib/people-balances'
import type { ContactDebt } from '../model/use-contact-debt'
import DebtChart from './DebtChart.vue'
import DebtMarkers from './DebtMarkers.vue'
import { TEXT_LINK_UNDERLINE } from '@/shared/ui/interactive'

/**
 * The debt box (boards 858478, 1013767, the panel of 848546): who owes whom and how much, what it is made of, the
 * month as steps with numbered operations (`chart`), «Записать возврат» and «Напомнить». Green when they owe me,
 * red when I owe them. Only what they owe me is reminded of. The board's «Олег должен вам» needs the person's gender: it reads «Олег · вам должны».
 * «Записать возврат» opens Settle debt (board 849569); with nothing owed there is nothing to return, and the button
 * records a new debt instead (Debt, board 849307 — the boards draw no other way to it). Days dragged on the chart turn
 * the parts line into what the debt did over them, with a link to the person's operations of those days.
 */
const props = defineProps<{ debt: ContactDebt; chart?: boolean }>()
const emit = defineEmits<{ remind: []; settle: []; lend: [] }>()
const { t, locale } = useI18n()
const { span } = useChartSpan()
const spanned = computed(() => {
  const days = props.debt.days.value
  const ends = props.chart ? spanIndexes(days.map((day) => day.date), span.value) : null
  if (!span.value || !ends) return null
  const { amount } = spanDelta(
    days.map((day) => day.balance ?? 0),
    ends.first,
    ends.last,
  )
  const contact = props.debt.contact.value?.id ?? null
  return { amount, label: formatChartSpan(span.value, locale.value), to: spanOperations(span.value, { contact_id: contact }) }
})

const side = computed(() => debtSide(props.debt.net.value))
const TINT = { owesMe: 'bg-success-soft', iOwe: 'bg-destructive-soft', settled: 'border border-border bg-card' } as const
/** A chart with no history, or only zeros, is a flat line: it stays hidden until there is a debt to draw. */
const hasHistory = computed(() => props.debt.days.value.some((day) => day.balance !== null && day.balance !== 0) || props.debt.markers.value.length > 0)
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
      <ChartSpanHead v-if="spanned" :label="spanned.label" class="h-5 text-sm font-medium text-muted-foreground" @clear="span = null">
        <Money :amount="spanned.amount" :currency="props.debt.currency.value" :decimals="0" signed />
      </ChartSpanHead>
      <p v-else class="truncate text-sm font-medium text-muted-foreground" data-contact-parts>
        <template v-if="props.debt.parts.value.length">
          <template v-for="(part, index) in props.debt.parts.value" :key="index">
            <template v-if="index"> + </template>
            <Money :amount="part.amount" :currency="part.currency" :decimals="0" />
            <!-- An event's part leads to the event (LINKS-AUDIT, People). -->
            <RouterLink
              v-if="part.eventId"
              :to="{ name: 'money-together-event', params: { id: part.eventId } }"
              :class="TEXT_LINK_UNDERLINE"
              data-contact-part-event
              >{{ t('peopleScreen.part.event', { title: part.title }) }}</RouterLink
            >
            <template v-else>{{ part.kind === 'loan' ? t('peopleScreen.part.loan') : t('peopleScreen.part.event', { title: part.title }) }}</template>
          </template>
        </template>
        <template v-else>&nbsp;</template>
      </p>
    </div>
    <template v-if="props.chart && hasHistory">
      <DebtChart v-model:span="span" :debt="props.debt" />
      <ChartSpanLink v-if="spanned" :to="spanned.to" class="-my-1" />
      <DebtMarkers :debt="props.debt" />
    </template>
    <ButtonRow>
      <Button class="h-11 text-base" data-contact-return @click="side === 'settled' ? emit('lend') : emit('settle')">
        {{ t(side === 'settled' ? 'peopleScreen.recordDebt' : 'peopleScreen.recordReturn') }}
      </Button>
      <Button variant="outline" class="h-11 bg-card text-base" data-contact-remind :disabled="side !== 'owesMe'" @click="emit('remind')">
        {{ t('peopleScreen.remind') }}
      </Button>
    </ButtonRow>
  </section>
</template>
