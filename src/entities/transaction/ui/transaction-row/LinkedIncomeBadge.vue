<script setup lang="ts">
import { Badge } from '@/shared/ui/badge'

import { useLinkedIncomeLabel } from '../../lib/linked-income'
import { TX_TAG_CLASS } from './transaction-row.constants'

/** «из дохода «Зарплата» за окт» on a row of a transfer that an income's distribution made (spec redesign-b B8). */
const props = defineProps<{ tx: Transaction }>()
const label = useLinkedIncomeLabel(() => props.tx)
</script>

<template>
  <Badge v-if="label" variant="secondary" :class="TX_TAG_CLASS" class="shrink! min-w-0 truncate" :title="label" data-tx-linked-income data-tour="tx-linked-income">
    {{ label }}
  </Badge>
</template>
