<script setup lang="ts">
import { CryptoOpPanelHost } from '@/widgets/crypto-operations'
import { TxCardHost } from '@/widgets/tx-card'
import { useIsPhone } from '@/shared/lib/phone'
import { PageColumn } from '@/shared/ui/page-container'

import { useReports } from './model/use-reports'
import BudgetHeader from './ui/BudgetHeader.vue'
import ReportCategories from './ui/reports/ReportCategories.vue'
import ReportFlow from './ui/reports/ReportFlow.vue'
import ReportInflation from './ui/reports/ReportInflation.vue'
import ReportPanel from './ui/reports/ReportPanel.vue'
import ReportsHead from './ui/reports/ReportsHead.vue'

/**
 * «Отчёты» (`/money/reports/:kind?`, the month in `?month=`; budget rework W6, decision D7): three reports, each
 * answering one question over the 12 months ending in the shown one — «Поток» (does a month make ends meet),
 * «Категории» (what grows), «Инфляция» (how the prices of the user's products moved; at the advanced level the capital in today's
 * money too). One reading column; the report is the address. The month and the reading («По периоду ▾») are chosen in the same quiet bar as on «Месяц». A month
 * selected in «Поток» or a category selected in «Категории» opens in the page's panel (a sheet on a phone) with the
 * operations it is made of (W7); an operation's card takes the panel's place.
 */
const screen = useReports()
const phone = useIsPhone()
</script>

<template>
  <PageColumn data-money-reports>
    <BudgetHeader :shown="screen.budget" plain />
    <ReportsHead :screen="screen" />
    <div class="min-w-0" data-tour="reports-body">
      <ReportFlow v-if="screen.tab.value === 'flow'" :screen="screen" />
      <ReportCategories v-else-if="screen.tab.value === 'categories'" :screen="screen" />
      <ReportInflation v-else :screen="screen" />
    </div>
    <ReportPanel v-if="phone" phone :screen="screen" />
    <template v-if="!phone" #panel>
      <TxCardHost>
        <CryptoOpPanelHost><ReportPanel v-if="screen.selection.value" :phone="false" :screen="screen" /></CryptoOpPanelHost>
      </TxCardHost>
    </template>
  </PageColumn>
</template>
