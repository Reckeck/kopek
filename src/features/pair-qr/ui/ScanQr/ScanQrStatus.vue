<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { AlertCircle } from 'lucide-vue-next'

import { errorCodeText } from '@/shared/lib/error-code-text'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'
import { Spinner } from '@/shared/ui/spinner'

import type { ScanWay } from '../../model/scan-machine'

/** `connecting` and `rejected`: the same for a scan and for a typed code. */
defineProps<{ state: { kind: 'connecting' } | { kind: 'rejected'; code: string; via: ScanWay } }>()
const emit = defineEmits<{ retry: [] }>()
const { t, te } = useI18n()
</script>

<template>
  <div v-if="state.kind === 'connecting'" class="flex flex-col items-center gap-3 py-4">
    <Spinner class="size-6" />
    <p class="text-sm" aria-live="polite">{{ t('pairQr.scan.connecting') }}</p>
  </div>
  <div v-else class="flex flex-col items-center gap-3">
    <Alert variant="destructive">
      <AlertCircle aria-hidden="true" />
      <AlertDescription>{{ errorCodeText(state.code, t, te) }}</AlertDescription>
    </Alert>
    <Button data-pair-retry @click="emit('retry')">{{ state.via === 'qr' ? t('pairQr.scan.again') : t('pairQr.code.again') }}</Button>
  </div>
</template>
