<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowDown, ArrowUp, SlidersHorizontal } from 'lucide-vue-next'

import { HEADER_ACTIONS_ID } from '@/shared/lib/header-actions'
import { useIsPhone } from '@/shared/lib/phone'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { SwitchRow } from '@/shared/ui/switch-row'

import { useHomeLayout } from '../model/use-home-layout'

/**
 * «Настроить» of Home (spec redesign A, 04 Home; D13): every drawn block with a switch to show it and ↑ ↓ to move it,
 * in the order this device shows them; each change shows at once and is kept in this browser. «Сбросить» brings back
 * the drawn order with every block on. The button sits in the top bar (a phone shows only its icon), so it costs Home no line.
 */
const { t } = useI18n()
const layout = useHomeLayout()
const open = ref(false)
const phone = useIsPhone()
</script>

<template>
  <Teleport defer :to="`#${HEADER_ACTIONS_ID}`">
    <Button
      variant="ghost"
      :size="phone ? 'icon' : 'sm'"
      class="gap-1.5 text-muted-foreground"
      :aria-label="phone ? t('homeLayout.open') : undefined"
      data-home-customize
      data-tour="home-customize"
      @click="open = true"
    >
      <SlidersHorizontal class="size-4" aria-hidden="true" /><span v-if="!phone">{{ t('homeLayout.open') }}</span>
    </Button>
  </Teleport>
  <Dialog v-model:open="open" :title="t('homeLayout.title')" :description="t('homeLayout.hint')" size="sheet" plain overlay="home-customize">
    <ul class="grid divide-y divide-border" data-home-layout>
      <li v-for="(block, index) in layout.order.value" :key="block" class="flex items-center gap-2" :data-home-layout-block="block">
        <SwitchRow
          :id="`home-block-${block}`"
          plain
          class="min-w-0 flex-1 py-2"
          :label="t(`homeLayout.block.${block}`)"
          :model-value="!layout.isHidden(block)"
          @update:model-value="(shown: boolean) => layout.toggle(block, shown)"
        />
        <Button
          variant="ghost"
          size="icon"
          class="shrink-0 text-muted-foreground"
          :disabled="index === 0"
          :aria-label="t('homeLayout.up', { block: t(`homeLayout.block.${block}`) })"
          data-home-layout-up
          @click="layout.move(block, -1)"
        >
          <ArrowUp class="size-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          class="shrink-0 text-muted-foreground"
          :disabled="index === layout.order.value.length - 1"
          :aria-label="t('homeLayout.down', { block: t(`homeLayout.block.${block}`) })"
          data-home-layout-down
          @click="layout.move(block, 1)"
        >
          <ArrowDown class="size-4" />
        </Button>
      </li>
    </ul>
    <template #footer>
      <Button size="lg" class="flex-1" data-home-layout-done @click="open = false">{{ t('homeLayout.done') }}</Button>
      <Button size="lg" variant="outline" class="px-5" :disabled="!layout.changed.value" data-home-layout-reset @click="layout.reset()">
        {{ t('homeLayout.reset') }}
      </Button>
    </template>
  </Dialog>
</template>
