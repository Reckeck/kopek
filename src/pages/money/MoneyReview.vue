<script setup lang="ts">
import { CryptoOpPanelHost } from '@/widgets/crypto-operations'
import { TxCardHost } from '@/widgets/tx-card'
import { useIsPhone } from '@/shared/lib/phone'
import { PageColumn } from '@/shared/ui/page-container'

import { useReview } from './model/use-review'
import ReportPanel from './ui/reports/ReportPanel.vue'
import ReviewAccounts from './ui/review/ReviewAccounts.vue'
import ReviewCapital from './ui/review/ReviewCapital.vue'
import ReviewChanges from './ui/review/ReviewChanges.vue'
import ReviewCompare from './ui/review/ReviewCompare.vue'
import ReviewFigures from './ui/review/ReviewFigures.vue'
import ReviewHead from './ui/review/ReviewHead.vue'
import ReviewInflation from './ui/review/ReviewInflation.vue'
import ReviewLazy from './ui/review/ReviewLazy.vue'
import ReviewMonths from './ui/review/ReviewMonths.vue'
import ReviewTodo from './ui/review/ReviewTodo.vue'
import ReviewWhere from './ui/review/ReviewWhere.vue'

/**
 * «Итоги» (`/money/review`, `?month=` the anchor, `?period=` the chip; budget v2, D8): one page top to bottom — the
 * to-do, the four figures and the months full width, then the other blocks as cells of a grid that the container's
 * width folds into one column. A block asks for its data once it comes near the screen. A month or a category picked
 * on a desktop opens in the page's panel, its operation card in the panel's place; on a phone the panel is a sheet.
 */
const screen = useReview()
const phone = useIsPhone()
</script>

<template>
  <PageColumn column-class="@container" data-money-review>
    <ReviewHead :screen="screen" />
    <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,24rem),1fr))] gap-4" data-tour="review-body" data-review-grid>
      <ReviewTodo class="col-span-full" :screen="screen" />
      <ReviewFigures class="col-span-full" :screen="screen" />
      <ReviewMonths class="col-span-full" :screen="screen" />
      <ReviewLazy @seen="screen.see('where')"><ReviewWhere :screen="screen" /></ReviewLazy>
      <ReviewLazy @seen="screen.see('changes')"><ReviewChanges :screen="screen" /></ReviewLazy>
      <ReviewLazy @seen="screen.see('compare')"><ReviewCompare :screen="screen" /></ReviewLazy>
      <ReviewLazy @seen="screen.see('accounts')"><ReviewAccounts :screen="screen" /></ReviewLazy>
      <ReviewLazy @seen="screen.see('capital')"><ReviewCapital :screen="screen" /></ReviewLazy>
      <ReviewLazy @seen="screen.see('inflation')"><ReviewInflation :screen="screen" /></ReviewLazy>
    </div>
    <ReportPanel v-if="phone" phone :screen="screen.panel" />
    <template v-if="!phone" #panel>
      <TxCardHost>
        <CryptoOpPanelHost><ReportPanel v-if="screen.panel.selection.value" :phone="false" :screen="screen.panel" /></CryptoOpPanelHost>
      </TxCardHost>
    </template>
  </PageColumn>
</template>
