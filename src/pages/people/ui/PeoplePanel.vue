<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { TransactionRow } from '@/entities/transaction'
import { txId } from '@/shared/lib/transactions'
import { provideTxContext } from '@/shared/lib/tx-context'
import { openTxDetails } from '@/shared/lib/tx-details'
import { emptyTxFilter, txFilterToQuery } from '@/shared/lib/tx-filter'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'
import { DetailPanel } from '@/shared/ui/detail-panel'
import { SectionState } from '@/shared/ui/section-state'
import { Skeleton } from '@/shared/ui/skeleton'

import { debtSide } from '../lib/people-balances'
import { useContactDebt } from '../model/use-contact-debt'
import DebtDialog from './DebtDialog.vue'
import RemindDialog from './RemindDialog.vue'
import SettleDebtDialog from './SettleDebtDialog.vue'

/**
 * The person picked on «Люди» or «Долги» (owner 27.11, Q34: only on a click, never auto-picked), as the sticky panel
 * beside the reading column: the name (it opens the person's page), the debt with what it is made of, «Записать
 * возврат» (or «Записать долг» when settled) and «Напомнить», then the last operations with them («Все ›» — the journal
 * filtered to the person). Neutral: the sum is coloured, not the box.
 */
const props = defineProps<{ contactId: string }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
provideTxContext()
const debt = useContactDebt(() => props.contactId)
const side = computed(() => debtSide(debt.net.value))
const TONE = { owesMe: 'text-money-income', iOwe: 'text-money-expense', settled: 'text-foreground' } as const
const history = computed(() => debt.history.data.value?.items ?? [])
const all = computed(() => ({ name: 'transactions', query: txFilterToQuery(emptyTxFilter({ contact_id: props.contactId })) }))
const remind = ref(false)
const settle = ref(false)
const lend = ref(false)
/** Another person picked in the open panel closes the dialogs of the one before (Q85). */
watch(
  () => props.contactId,
  () => {
    remind.value = settle.value = lend.value = false
  },
)
</script>

<template>
  <DetailPanel from="md" :content-key="props.contactId" :aria-label="debt.contact.value?.name" data-people-panel @close="emit('close')">
    <div class="flex flex-col gap-4 p-6">
      <RouterLink
        :to="{ name: 'people-contact', params: { id: props.contactId } }"
        class="mr-10 min-w-0 truncate rounded-md text-xl font-semibold hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        data-people-panel-name
      >
        {{ debt.contact.value?.name ?? '' }}
      </RouterLink>
      <div class="grid min-w-0" data-tour="contact-debt">
        <p class="truncate text-sm text-muted-foreground">{{ t(`peopleScreen.side.${side}`) }}</p>
        <p class="figure truncate" :class="TONE[side]">
          <Skeleton v-if="debt.pending.value" class="my-1 h-6.5 w-32" />
          <Money v-else :amount="Math.abs(debt.net.value)" :currency="debt.currency.value" :decimals="0" />
        </p>
        <p class="truncate text-sm text-muted-foreground" data-people-panel-parts>
          <template v-for="(part, index) in debt.parts.value" :key="index">
            <template v-if="index"> + </template>
            <Money :amount="part.amount" :currency="part.currency" :decimals="0" />
            {{ part.kind === 'loan' ? t('peopleScreen.part.loan') : t('peopleScreen.part.event', { title: part.title }) }}
          </template>
          <template v-if="!debt.parts.value.length">&nbsp;</template>
        </p>
      </div>
      <ButtonRow>
        <Button class="h-11 text-base" data-people-panel-return @click="side === 'settled' ? (lend = true) : (settle = true)">
          {{ t(side === 'settled' ? 'peopleScreen.recordDebt' : 'peopleScreen.recordReturn') }}
        </Button>
        <Button variant="outline" class="h-11 bg-card text-base" :disabled="side !== 'owesMe'" data-people-panel-remind @click="remind = true">
          {{ t('peopleScreen.remind') }}
        </Button>
      </ButtonRow>
      <section class="grid min-w-0 gap-1" data-people-panel-history>
        <div class="flex items-center justify-between gap-3">
          <h3 class="text-base font-medium">{{ t('peopleScreen.history', { name: debt.contact.value?.name ?? '' }) }}</h3>
          <RouterLink
            :to="all"
            class="-my-2.5 inline-flex shrink-0 items-center gap-0.5 rounded-md py-2.5 text-sm text-muted-foreground hover:text-foreground
              focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {{ t('peopleScreen.all') }}<ChevronRight class="size-4" />
          </RouterLink>
        </div>
        <SectionState
          compact
          :loading="debt.history.isPending.value"
          :error="debt.history.error.value"
          :empty="!history.length"
          :empty-title="t('peopleScreen.noHistory')"
          skeleton="operations"
          :rows="3"
          @retry="debt.history.refetch()"
        >
          <div class="-mx-6 divide-y divide-border">
            <TransactionRow v-for="tx in history" :key="txId(tx)" class="min-w-0 px-6" :tx="tx" density="compact" day-last openable @open="openTxDetails" />
          </div>
        </SectionState>
      </section>
      <RemindDialog v-model:open="remind" :debt="debt" />
      <SettleDebtDialog v-model:open="settle" :debt="debt" />
      <DebtDialog v-model:open="lend" :person="props.contactId" />
    </div>
  </DetailPanel>
</template>
