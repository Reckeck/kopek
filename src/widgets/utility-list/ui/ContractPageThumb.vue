<script setup lang="ts">
import { FileText } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

import { usePageImage } from '../model/use-page-image'

/** One page of the contract as a small card: the image itself, or a file mark for a PDF; «стр. N» under it. */
const props = defineProps<{ page: Attachment; number: number; label: string }>()
const src = usePageImage(() => props.page)
</script>

<template>
  <Button
    type="button"
    variant="outline"
    class="relative grid h-20 w-[60px] shrink-0 place-items-end overflow-hidden rounded-lg bg-muted p-0 text-xs font-normal text-muted-foreground"
    :aria-label="`${props.label} ${props.number}`"
    data-contract-page
  >
    <img v-if="src" :src="src" :alt="props.page.title" class="absolute inset-0 size-full object-cover" />
    <FileText v-else class="absolute inset-0 m-auto size-6" />
    <span class="relative w-full bg-card/80 pb-1 text-center">{{ props.label }} {{ props.number }}</span>
  </Button>
</template>
