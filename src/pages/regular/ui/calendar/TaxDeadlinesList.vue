<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Percent } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { formatDayMonth } from '@/shared/lib/format'
import { Card } from '@/shared/ui/card'
import { ListRow } from '@/shared/ui/list-row'
import { interactiveVariants } from '@/shared/ui/interactive'

import RegularCardHead from '../RegularCardHead.vue'

/** «Дальше · налоги» of the payments calendar (board «Payments calendar — taxes»): the open tax deadlines; a row opens «Сроки». */
defineProps<{ lines: readonly { deadline: TaxDeadline; left: number }[] }>()
const { t } = useI18n()
</script>

<template>
  <Card flush class="overflow-hidden" data-payments-taxes>
    <RegularCardHead :title="t('paymentsCalendar.taxes')" />
    <div class="divide-y divide-border">
      <RouterLink
        v-for="line in lines"
        :key="`${line.deadline.kind}-${line.deadline.date}`"
        :to="{ name: 'money-tax-calendar' }"
        class="block px-4" :class="interactiveVariants({ kind: 'row' })"
        :data-payments-tax="line.deadline.kind"
      >
        <ListRow
          size="large"
          :title="t(`taxBoard.kind.${line.deadline.kind}`)"
          :subtitle="`${formatDayMonth(line.deadline.date)} ${line.deadline.date.slice(0, 4)} · ${t('paymentsCalendar.taxEstimate')}`"
          :icon="Percent"
          tone="ink"
        >
          <template #value><Money :amount="-line.left" currency="rub" :decimals="0" flow="expense" /></template>
        </ListRow>
      </RouterLink>
    </div>
  </Card>
</template>
