<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { pageEntityKey } from '@/shared/lib/entity-link'
import { interactiveVariants } from '@/shared/ui/interactive'
import { ListRow } from '@/shared/ui/list-row'
import { SectionState } from '@/shared/ui/section-state'

import { accountRows } from '../../lib/review-accounts'
import type { ReviewScreen } from '../../model/use-review'
import BudgetBlock from '../budget/BudgetBlock.vue'
import ReportSkipped from '../reports/ReportSkipped.vue'

/**
 * R7 «По счетам и валютам»: what each account paid out over the period (`screen.queries.accounts`), in the report
 * currency, with the amounts as paid under it when the account paid in another one; a row opens the account.
 */
const props = defineProps<{ screen: ReviewScreen }>()
const { t } = useI18n()
const query = computed(() => props.screen.queries.accounts)
const report = computed(() => query.value.data.value ?? null)
const rows = computed(() => (report.value ? accountRows(report.value) : []))
const pageOf = (id: string) => ({ name: 'wallet', params: { id } })
</script>

<template>
  <BudgetBlock :title="t('budgetReview.accounts.title')" data-review-accounts data-tour="review-accounts">
    <SectionState
      :loading="query.isPending.value"
      :error="query.error.value"
      :empty="!rows.length"
      :empty-title="t('budgetReview.bottom.accounts.empty')"
      compact
      :rows="4"
      skeleton="list"
      @retry="query.refetch()"
    >
      <div class="grid min-w-0 gap-2">
        <ul class="min-w-0 divide-y divide-border">
          <li v-for="row in rows" :key="row.id" class="min-w-0">
            <RouterLink
              :to="pageOf(row.id)"
              :data-entity="pageEntityKey(pageOf(row.id))"
              class="flex min-w-0 items-center gap-2 rounded-md px-2"
              :class="interactiveVariants({ kind: 'row' })"
              data-review-account
            >
              <ListRow class="min-w-0 flex-1" size="compact" :title="row.name" wrap-subtitle>
                <template v-if="row.native.length" #subtitle>
                  <span class="flex flex-wrap gap-x-1" data-review-account-native>
                    <template v-for="(entry, index) in row.native" :key="entry.currency">
                      <span v-if="index > 0" aria-hidden="true">+</span>
                      <Money class="tabular-nums" :amount="entry.amount" :currency="entry.currency" />
                    </template>
                  </span>
                </template>
                <template #value><Money :amount="row.base" :currency="report?.currency" :decimals="0" /></template>
              </ListRow>
              <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </RouterLink>
          </li>
        </ul>
        <ReportSkipped
          :count="report?.skipped_no_rate ?? 0"
          :from="props.screen.range.value.from"
          :to="props.screen.range.value.to"
        />
      </div>
    </SectionState>
  </BudgetBlock>
</template>
