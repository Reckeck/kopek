<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/shared/ui/sheet'

/**
 * The camera is on: its picture is the native view behind the page. While this layer is open the page under it is
 * see-through (`data-camera` on the root, styles.css), so only the frame to aim at, the line of help and the ways out
 * are drawn over the picture. It is a Reka sheet, so «Back» closes it before anything under it.
 */
const props = defineProps<{ codeCard: boolean }>()
const emit = defineEmits<{ cancel: []; code: [] }>()
const { t } = useI18n()

const root = document.documentElement
onMounted(() => root.setAttribute('data-camera', ''))
onBeforeUnmount(() => root.removeAttribute('data-camera'))
</script>

<template>
  <Sheet :open="true" @update:open="(open) => !open && emit('cancel')">
    <SheetContent
      overlay="qr-camera"
      side="right"
      hide-close
      no-overlay
      class="camera-layer grid h-dvh w-full grid-rows-[1fr_auto_1fr] justify-items-center gap-6 overflow-hidden border-0 bg-transparent px-6 text-white sm:w-full sm:max-w-none"
      data-camera-layer
    >
      <SheetTitle class="relative self-end text-lg font-semibold">{{ t('pairQr.scan.open') }}</SheetTitle>
      <div class="camera-frame aspect-square w-full max-w-64 rounded-3xl border-2 border-white" aria-hidden="true" data-camera-frame />
      <div class="grid content-between justify-items-center gap-4 pb-6 text-center">
        <SheetDescription class="max-w-72 text-sm text-white" aria-live="polite">{{ t('pairQr.scan.hint') }}</SheetDescription>
        <div class="grid justify-items-center gap-2">
          <Button v-if="props.codeCard" variant="link" class="text-white" data-camera-code @click="emit('code')">
            {{ t('pairQr.scan.typeInstead') }}
          </Button>
          <Button size="lg" class="min-w-48" data-camera-cancel @click="emit('cancel')">{{ t('actions.cancel') }}</Button>
        </div>
      </div>
    </SheetContent>
  </Sheet>
</template>
