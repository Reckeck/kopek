<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronLeft, ChevronRight, Download, FileText, Share2, X } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/shared/ui/sheet'

import { isImagePage, usePageImage } from '../model/use-page-image'

/**
 * The contract in full screen (mockup 4): one page at a time, a swipe or the arrows (also ← →) turn it, «Договор · стр. 2 из 3»
 * on top, dots under it, ⤴ opens the page in the system program (to show or send it) and the arrow saves a copy. A
 * page that is not an image (a PDF) is a file card with the same ⤴. It is a Reka sheet, so «Back» closes it.
 */
const props = defineProps<{
  pages: Attachment[]
  title: string
  actions: { open: (item: Attachment) => unknown; saveAs: { mutate: (item: Attachment) => unknown } }
}>()
const open = defineModel<boolean>('open', { required: true })
const index = defineModel<number>('index', { default: 0 })
const { t } = useI18n()

const count = computed(() => props.pages.length)
const page = computed(() => props.pages[Math.min(index.value, Math.max(count.value - 1, 0))])
const image = usePageImage(page)
const go = (step: number) => {
  if (count.value) index.value = (index.value + step + count.value) % count.value
}

const SWIPE_PX = 48
const startX = ref<number | null>(null)
function swipeEnd(event: PointerEvent) {
  if (startX.value === null) return
  const delta = event.clientX - startX.value
  startX.value = null
  if (Math.abs(delta) >= SWIPE_PX) go(delta < 0 ? 1 : -1)
}
function onKey(event: KeyboardEvent) {
  if (event.key === 'ArrowLeft') go(-1)
  if (event.key === 'ArrowRight') go(1)
}
watch(open, (isOpen) => (isOpen ? window.addEventListener('keydown', onKey) : window.removeEventListener('keydown', onKey)))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent
      overlay="contract-viewer"
      side="right"
      hide-close
      class="grid h-dvh w-full grid-rows-[auto_1fr_auto] gap-0 bg-black p-0 text-white sm:w-full sm:max-w-none"
      data-contract-viewer
    >
      <SheetTitle class="sr-only">{{ props.title }}</SheetTitle>
      <SheetDescription class="sr-only">{{ t('rentContract.viewerHint') }}</SheetDescription>
      <header class="flex items-center justify-between gap-2 px-2 pt-safe">
        <Button variant="ghost" size="icon" class="text-white" :aria-label="t('actions.close')" @click="open = false"><X class="size-5" /></Button>
        <span class="text-sm text-white/70" data-contract-counter>
          {{ t('rentContract.pageOf', { title: props.title, number: index + 1, count }) }}
        </span>
        <div class="flex">
          <Button v-if="page" variant="ghost" size="icon" class="text-white" :aria-label="t('attachments.saveAs')" @click="props.actions.saveAs.mutate(page)">
            <Download class="size-5" />
          </Button>
          <Button v-if="page" variant="ghost" size="icon" class="text-white" :aria-label="t('rentContract.share')" data-contract-share @click="props.actions.open(page)">
            <Share2 class="size-5" />
          </Button>
        </div>
      </header>
      <div
        class="relative grid min-h-0 touch-pan-y place-items-center px-6"
        @pointerdown="startX = $event.clientX"
        @pointerup="swipeEnd"
        @pointercancel="startX = null"
      >
        <img
          v-if="image && page && isImagePage(page)"
          :src="image"
          :alt="page.title"
          class="max-h-full max-w-full select-none rounded-md object-contain"
          draggable="false"
          data-contract-image
        />
        <div v-else class="grid place-items-center gap-2 text-white/70"><FileText class="size-12" /><span>{{ page?.title }}</span></div>
        <Button v-if="count > 1" variant="ghost" size="icon" class="absolute left-1 text-white" :aria-label="t('rentContract.previous')" data-contract-prev @click="go(-1)">
          <ChevronLeft class="size-6" />
        </Button>
        <Button v-if="count > 1" variant="ghost" size="icon" class="absolute right-1 text-white" :aria-label="t('rentContract.next')" data-contract-next @click="go(1)">
          <ChevronRight class="size-6" />
        </Button>
      </div>
      <div class="flex justify-center gap-1.5 py-4 pb-safe" aria-hidden="true">
        <i v-for="(_, dot) in props.pages" :key="dot" class="block size-2 rounded-full" :class="dot === index ? 'bg-white' : 'bg-white/30'" />
      </div>
    </SheetContent>
  </Sheet>
</template>
