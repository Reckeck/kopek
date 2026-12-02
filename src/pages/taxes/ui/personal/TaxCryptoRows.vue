<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Badge } from '@/shared/ui/badge'
import { Card } from '@/shared/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

import TaxCardHead from '../TaxCardHead.vue'

/**
 * The year's crypto trades as the gain is made of them (receipt-tax-cashback M5): proceeds, cost, fee and the result of
 * each, in the tax currency at the trade's day. A sale whose cost is unknown is listed and flagged, its result stays
 * zero. The table scrolls sideways on a phone like the other tables.
 */
defineProps<{ rows: CryptoTradeRow[]; currency: string }>()
const { t } = useI18n()
const HEAD = 'h-9 text-xs font-normal text-muted-foreground'
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="crypto-rows" data-tax-crypto-rows>
    <TaxCardHead :title="t('taxPersonal.rows')" />
    <Table class="[&_td]:whitespace-nowrap [&_th]:whitespace-nowrap">
      <TableHeader>
        <TableRow>
          <TableHead :class="HEAD">{{ t('taxPersonal.col.trade') }}</TableHead>
          <TableHead :class="[HEAD, 'text-right']">{{ t('taxPersonal.col.proceeds') }}</TableHead>
          <TableHead :class="[HEAD, 'text-right']">{{ t('taxPersonal.col.cost') }}</TableHead>
          <TableHead :class="[HEAD, 'text-right']">{{ t('taxPersonal.col.fee') }}</TableHead>
          <TableHead :class="[HEAD, 'text-right']">{{ t('taxPersonal.col.gain') }}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow v-for="(row, index) in rows" :key="`${row.date}:${row.asset}:${index}`" :data-tax-crypto-row="row.asset">
          <TableCell class="whitespace-nowrap">
            <span class="block font-medium">{{ row.asset.toUpperCase() }} · {{ row.quantity }}</span>
            <span class="block text-xs text-muted-foreground">{{ row.date }} · {{ row.store }}</span>
          </TableCell>
          <TableCell class="text-right"><Money :amount="row.proceeds" :currency="currency" :decimals="0" :convert="false" /></TableCell>
          <TableCell class="text-right">
            <Badge v-if="!row.cost_known" variant="outline" data-tax-crypto-unknown>{{ t('taxPersonal.unknownCost') }}</Badge>
            <Money v-else :amount="row.cost" :currency="currency" :decimals="0" :convert="false" />
          </TableCell>
          <TableCell class="text-right"><Money :amount="row.fee" :currency="currency" :decimals="0" :convert="false" /></TableCell>
          <TableCell class="text-right">
            <Money v-if="row.cost_known" :amount="row.gain" :currency="currency" :decimals="0" :convert="false" signed colored />
            <span v-else class="text-muted-foreground">—</span>
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </Card>
</template>
