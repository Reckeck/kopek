<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'
import { SectionState } from '@/shared/ui/section-state'

import { useContactTurnover } from '../model/use-contact-turnover'
import PeopleCardHeader from './PeopleCardHeader.vue'

/**
 * «Оборот» of a contact: what I sent them and what they sent me over all time, in the base currency at the price
 * stamped on each operation, and how many operations it is made of. Nothing passed: the card is not drawn.
 */
const props = defineProps<{ contactId: string }>()
const { t } = useI18n()
const turnover = useContactTurnover(() => props.contactId)
const data = computed(() => turnover.data.value)
const rows = computed(() => [
  { key: 'sent', amount: data.value?.sent_base ?? '0' },
  { key: 'received', amount: data.value?.received_base ?? '0' },
])
</script>

<template>
  <Card v-if="turnover.isPending.value || turnover.error.value || data?.tx_count" flush class="overflow-hidden" data-contact-turnover data-tour="contact-turnover">
    <PeopleCardHeader :title="t('peopleScreen.turnover.title')" :subtitle="data ? t('peopleScreen.turnover.count', { count: data.tx_count }, data.tx_count) : undefined" />
    <SectionState
      :loading="turnover.isPending.value"
      :error="turnover.error.value"
      :empty="false"
      compact
      :rows="2"
      @retry="turnover.refetch()"
    >
      <ul class="px-4 pb-3">
        <li
          v-for="row in rows"
          :key="row.key"
          class="flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0"
          :data-contact-turnover-row="row.key"
        >
          <span class="min-w-0 truncate text-muted-foreground">{{ t(`peopleScreen.turnover.${row.key}`) }}</span>
          <span class="shrink-0 font-medium tabular-nums">
            <Money :amount="row.amount" :currency="data?.base_currency ?? ''" :decimals="0" />
          </span>
        </li>
      </ul>
    </SectionState>
  </Card>
</template>
