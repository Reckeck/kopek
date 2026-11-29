<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'

import { openEntity } from '@/shared/lib/entity-link'
import { Button } from '@/shared/ui/button'

import { useTxOrigin } from '../model/use-tx-origin'

/** «Создано автоматизацией «Зарплата» · за 5 нояб. ›» (Q111): who made the operation, leading to it. */
const props = defineProps<{ tx: Transaction }>()

const origin = useTxOrigin(() => props.tx)

function open() {
  if (origin.value?.target) openEntity(origin.value.target)
}
</script>

<template>
  <Button
    v-if="origin?.target"
    variant="ghost"
    size="block"
    class="-mx-2 h-auto min-h-5 justify-between gap-3 px-2 py-0 font-medium"
    data-tx-card-origin
    @click="open"
  >
    <span class="truncate">{{ origin.text }}</span>
    <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
  </Button>
  <p v-else-if="origin" class="truncate text-sm font-medium" data-tx-card-origin>{{ origin.text }}</p>
</template>
