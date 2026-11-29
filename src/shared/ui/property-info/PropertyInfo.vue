<script setup lang="ts">
import { onScopeDispose, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Info } from 'lucide-vue-next'
import { PopoverArrow, TooltipArrow, TooltipContent, TooltipPortal, TooltipRoot, TooltipTrigger } from 'reka-ui'

import { pushBackLayer } from '@/shared/lib/back-stack'
import { useCoarsePointer } from '@/shared/lib/phone'
import { cn } from '@/shared/lib/utils'
import { Label } from '@/shared/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover'

import { BUBBLE_CLASS, INFO_DELAY_MS } from './property-info.constants'
import type { PropertyInfoProps } from './property-info.types'

/**
 * A field's label with its ⓘ (owner Q90): the label (red `*` when required), then — only when `info` is given — an
 * icon whose bubble says what the field means. A mouse gets the bubble 150 ms after hover and at once on keyboard
 * focus, Esc or leaving closes it; a finger taps it open as a popover (a tap outside, Esc or «Назад» closes it).
 * The icon is a fixed 16 px box beside the label, so nothing moves; its text is linked by `aria-describedby`.
 */
const props = withDefaults(defineProps<PropertyInfoProps>(), { info: undefined, required: false, for: undefined, labelClass: undefined })
const { t } = useI18n()
const coarse = useCoarsePointer()
const textId = useId()
const tapped = ref(false)

let releaseBack: (() => void) | null = null
watch(tapped, (open) => {
  releaseBack?.()
  releaseBack = open ? pushBackLayer(() => (tapped.value = false)) : null
})
onScopeDispose(() => releaseBack?.())

const TRIGGER = [
  'touch-hit-xl inline-flex size-4 shrink-0 cursor-help items-center justify-center rounded-full text-muted-foreground hover:text-foreground',
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
]
</script>

<template>
  <span class="inline-flex min-w-0 items-center gap-1.5" data-property-info>
    <Label :for="props.for" :required="props.required" :class="props.labelClass">{{ props.label }}</Label>
    <template v-if="props.info">
      <span :id="textId" class="sr-only">{{ props.info }}</span>
      <Popover v-if="coarse" v-model:open="tapped">
        <PopoverTrigger type="button" :class="TRIGGER" :aria-label="t('fieldInfo.label')" :aria-describedby="textId" data-field-info>
          <Info class="size-4" aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent overlay="field-info" side="top" :collision-padding="12" :class="cn(BUBBLE_CLASS, 'w-auto p-2')" data-field-info-text>
          {{ props.info }}
          <PopoverArrow class="fill-popover stroke-border" :width="10" :height="5" />
        </PopoverContent>
      </Popover>
      <TooltipRoot v-else :delay-duration="INFO_DELAY_MS">
        <TooltipTrigger type="button" :class="TRIGGER" :aria-label="t('fieldInfo.label')" data-field-info>
          <Info class="size-4" aria-hidden="true" />
        </TooltipTrigger>
        <TooltipPortal>
          <TooltipContent side="top" :side-offset="6" :collision-padding="12" :class="BUBBLE_CLASS" data-field-info-text>
            {{ props.info }}
            <TooltipArrow class="fill-popover stroke-border" :width="10" :height="5" />
          </TooltipContent>
        </TooltipPortal>
      </TooltipRoot>
    </template>
  </span>
</template>
