<script setup lang="ts">
import { computed } from 'vue'
import { ChevronRight } from 'lucide-vue-next'
import type { RouteLocationRaw } from 'vue-router'
import { RouterLink } from 'vue-router'

import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { interactiveVariants } from '@/shared/ui/interactive'

/**
 * One row of a settings card (board 394733 «Field row»): the name on the left in grey, the value in ink and `›` on
 * the right. With `to` the row is a link, else a button that opens its sheet. `fixed` is a value that is only shown:
 * no chevron, no click; `muted` greys the value («выключено», «скоро»); `wrap` lets a long value break onto a second line
 * instead of being cut («недоступно на этом устройстве» on a phone).
 */
const props = defineProps<{ label: string; value?: string; to?: RouteLocationRaw; fixed?: boolean; muted?: boolean; wrap?: boolean }>()
const emit = defineEmits<{ click: [] }>()
const link = computed(() => Boolean(props.to) && !props.fixed)
/** The one element of the row: a link, or a button (disabled while fixed). */
const target = computed(() => (link.value ? { is: RouterLink, to: props.to } : { is: 'button', type: 'button', disabled: props.fixed }))
</script>

<template>
  <Button
    as-child
    variant="row"
    :class="
      cn(
        'h-auto min-h-11 justify-between rounded-none gap-3 py-3 text-sm font-normal data-[state=open]:bg-transparent disabled:opacity-100',
        interactiveVariants({ kind: 'row', bleed: true }),
      )
    "
    @click="!link && emit('click')"
  >
    <component :is="target.is" v-bind="{ ...target, is: undefined }" data-settings-row>
      <span class="shrink-0 text-muted-foreground">{{ props.label }}</span>
      <span class="flex min-w-0 items-center gap-2">
        <span
          v-if="props.value"
          class="text-right font-medium"
          :class="[props.muted ? 'text-muted-foreground' : 'text-foreground', props.wrap ? 'whitespace-normal break-words' : 'truncate']"
          :data-settings-value-wrap="props.wrap || undefined"
        >
          {{ props.value }}
        </span>
        <ChevronRight v-if="!props.fixed" class="size-4.5 shrink-0 text-muted-foreground" />
      </span>
    </component>
  </Button>
</template>
