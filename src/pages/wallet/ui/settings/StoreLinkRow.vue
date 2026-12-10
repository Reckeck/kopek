<script setup lang="ts">
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { interactiveVariants } from '@/shared/ui/interactive'
import { ListRow } from '@/shared/ui/list-row'

import { STORE_LINK_ICON } from '../../lib/store-link-icons'
import type { OperationLine } from '../../model/use-store-links'

/**
 * One record that holds the account. With a target it is a button with a chevron (a tap opens the record); without
 * one it is a plain row, so the two never look alike. Every row is 64 px, one line or two.
 */
const props = defineProps<{ link: StoreLink; title: string; note?: string; operation?: OperationLine }>()
const emit = defineEmits<{ open: [] }>()
</script>

<template>
  <Button
    v-if="props.link.link"
    type="button"
    variant="ghost"
    :class="['h-auto w-full justify-start rounded-md px-0 py-0 text-left font-normal', interactiveVariants({ kind: 'row' })]"
    data-store-link
    @click="emit('open')"
  >
    <ListRow class="w-full" size="withControl" :icon="STORE_LINK_ICON[props.link.kind]" :title="props.title" :subtitle="props.note">
      <template #value>
        <span class="flex items-center gap-2">
          <Money v-if="props.operation?.amount" :amount="props.operation.amount" :currency="props.operation.currency" signed />
          <ChevronRight class="size-4 text-muted-foreground" aria-hidden="true" />
        </span>
      </template>
    </ListRow>
  </Button>
  <ListRow v-else size="withControl" :icon="STORE_LINK_ICON[props.link.kind]" :title="props.title" :subtitle="props.note" data-store-link>
    <template v-if="props.operation?.amount" #value>
      <Money :amount="props.operation.amount" :currency="props.operation.currency" signed />
    </template>
  </ListRow>
</template>
