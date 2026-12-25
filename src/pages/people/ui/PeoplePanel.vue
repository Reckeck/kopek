<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { OperationsFeed } from '@/widgets/operations-feed'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'
import { DetailPanel, DetailPanelScroll } from '@/shared/ui/detail-panel'
import { Skeleton } from '@/shared/ui/skeleton'

import { debtSide } from '../lib/people-balances'
import { useContactDebt } from '../model/use-contact-debt'
import DebtDialog from './DebtDialog.vue'
import RemindDialog from './RemindDialog.vue'
import SettleDebtDialog from './SettleDebtDialog.vue'
import { TEXT_LINK_UNDERLINE } from '@/shared/ui/interactive'

/**
 * The person picked on «Люди» or «Долги» (owner 27.11, Q34: only on a click, never auto-picked), as the sticky panel
 * beside the reading column: the name (it opens the person's page), the debt with what it is made of, «Записать
 * возврат» (or «Записать долг» when settled) and «Напомнить», then the operations feed locked to them (a row opens its
 * card in this panel's place; closing the card brings the person back). Neutral: the sum is coloured, not the box.
 */
const props = defineProps<{ contactId: string }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const debt = useContactDebt(() => props.contactId)
const side = computed(() => debtSide(debt.net.value))
const TONE = { owesMe: 'text-money-income', iOwe: 'text-money-expense', settled: 'text-foreground' } as const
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
    <DetailPanelScroll>
      <div class="flex flex-col gap-4 p-6">
        <RouterLink
          :to="{ name: 'people-contact', params: { id: props.contactId } }"
          :class="[TEXT_LINK_UNDERLINE, 'mr-10 min-w-0 truncate rounded-md text-xl font-semibold']"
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
          <Button data-people-panel-return @click="side === 'settled' ? (lend = true) : (settle = true)">
            {{ t(side === 'settled' ? 'peopleScreen.recordDebt' : 'peopleScreen.recordReturn') }}
          </Button>
          <Button variant="outline" class="bg-card" :disabled="side !== 'owesMe'" data-people-panel-remind @click="remind = true">
            {{ t('peopleScreen.remind') }}
          </Button>
        </ButtonRow>
        <OperationsFeed
          bare
          pad="panel"
          class="-mx-6"
          :title="t('peopleScreen.history', { name: debt.contact.value?.name ?? '' })"
          :locked="{ contact_id: props.contactId }"
          day-last
          :empty-title="t('peopleScreen.noHistory')"
          data-people-panel-history
        />
        <RemindDialog v-model:open="remind" :debt="debt" />
        <SettleDebtDialog v-model:open="settle" :debt="debt" />
        <DebtDialog v-model:open="lend" :person="props.contactId" />
      </div>
    </DetailPanelScroll>
  </DetailPanel>
</template>
