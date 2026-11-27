<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'

/**
 * The closed `StoreLeafSelect` as a line of a form card (board 529064 «Где копим»): the name on the left (with the red
 * `*` of a required field), the wallet and `›` on the right.
 */
const props = defineProps<{
  picked: StoreTreeNode | null
  rowLabel: string
  placeholder?: string
  invalid?: boolean
  required?: boolean
  id?: string
  open: boolean
}>()

const { t } = useI18n()
</script>

<template>
  <Button
    :id="props.id"
    variant="ghost"
    :class="cn('h-auto w-full justify-between gap-3 rounded-none px-0 py-3 font-normal hover:bg-transparent', 'active:bg-transparent data-[state=open]:bg-transparent',
      props.invalid && 'text-destructive')"
    :aria-invalid="props.invalid || undefined"
    aria-haspopup="listbox"
    :aria-expanded="props.open"
  >
    <span class="shrink-0 text-body" :class="props.invalid ? 'text-destructive' : 'text-muted-foreground'">
      {{ props.rowLabel }}<span v-if="props.required" class="text-destructive" aria-hidden="true"> *</span>
    </span>
    <span class="ml-auto min-w-0 truncate text-right text-body font-medium">
      {{ props.picked ? props.picked.path.join(' · ') : (props.placeholder ?? t('store.pickLeaf')) }}
    </span>
    <ChevronRight class="size-4 shrink-0 text-muted-foreground" />
  </Button>
</template>
