<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Split } from 'lucide-vue-next'

import { incomeParts } from '@/entities/transaction'
import { IncomeSplitSheet } from '@/features/income-distribute'
import { txKind } from '@/shared/lib/transactions'
import { Button } from '@/shared/ui/button'

/**
 * «Разложить по счетам» of an income not yet laid out (spec redesign-b B9): an income that arrived in parts or is
 * already distributed has none (its parts are in «Разложено» above).
 */
const props = defineProps<{ tx: Transaction }>()
const { t } = useI18n()
const open = ref(false)
const free = computed(
  () => txKind(props.tx) === 'topup' && 'topup' in props.tx && !props.tx.topup.parts?.length && !incomeParts(props.tx).length,
)
</script>

<template>
  <template v-if="free">
    <Button variant="outline" class="justify-start gap-2" data-tx-card-split data-tour="tx-card-split" @click="open = true">
      <Split class="size-4" aria-hidden="true" />{{ t('incomeSplit.title') }}
    </Button>
    <IncomeSplitSheet v-model:open="open" :income="props.tx" />
  </template>
</template>
