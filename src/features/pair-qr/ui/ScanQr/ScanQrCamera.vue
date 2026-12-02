<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ScanLine } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

/** The camera is on: a frame to aim at and one line of help. The picture itself is the native view behind. */
const emit = defineEmits<{ cancel: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="flex flex-col items-center gap-3 text-center">
    <div class="flex aspect-square w-full max-w-64 items-center justify-center rounded-lg border-2 border-dashed border-strong bg-muted">
      <ScanLine class="size-12 text-muted-foreground" aria-hidden="true" />
    </div>
    <p class="text-sm text-muted-foreground" aria-live="polite">{{ t('pairQr.scan.hint') }}</p>
    <Button variant="outline" @click="emit('cancel')">{{ t('actions.cancel') }}</Button>
  </div>
</template>
