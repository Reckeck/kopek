<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CopyCheck } from 'lucide-vue-next'

import { openTxDetails } from '@/shared/lib/tx-details'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'

/**
 * Q124: the exchange being typed looks like one already stored that day (same wallet given from, same sum got) —
 * «Похожая операция уже есть · Открыть», before the save, which stays open: two real exchanges are allowed. «Открыть» closes the form for its card.
 */
const props = defineProps<{ tx: Transaction }>()
const emit = defineEmits<{ opened: [] }>()
const { t } = useI18n()

function show() {
  emit('opened')
  openTxDetails(props.tx)
}
</script>

<template>
  <Alert variant="warning" class="items-center *:data-[slot=alert-description]:text-foreground" data-quick-similar>
    <CopyCheck />
    <AlertDescription class="flex items-center justify-between gap-3">
      <span>{{ t('quickSimilar.exists') }}</span>
      <Button type="button" variant="link" size="sm" class="h-auto shrink-0 px-0 font-medium text-foreground" data-quick-similar-open @click="show">
        {{ t('actions.open') }}
      </Button>
    </AlertDescription>
  </Alert>
</template>
