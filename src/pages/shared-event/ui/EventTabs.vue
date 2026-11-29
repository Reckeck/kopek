<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { TabsList, TabsRoot, TabsTrigger } from 'reka-ui'

import { cn } from '@/shared/lib/utils'
import { SEGMENT_CLASS, SEGMENT_LIST_CLASS } from '@/shared/ui/tabs'

import { EVENT_TABS, type EventTab } from '../lib/event-tab'

/** «Покупки | Кто кому | План» (boards 850508, 851216, 850637: a 44 px track, three equal segments); the tab lives in `?tab=`. */
const tab = defineModel<EventTab>({ required: true })
const { t } = useI18n()
</script>

<template>
  <TabsRoot :model-value="tab" activation-mode="manual" @update:model-value="(value) => (tab = value as EventTab)">
    <TabsList :class="cn(SEGMENT_LIST_CLASS, 'w-full')" data-tour="event-tabs" data-event-tabs>
      <TabsTrigger v-for="item in EVENT_TABS" :key="item" :value="item" :class="SEGMENT_CLASS" :data-event-tab="item">
        {{ t(`eventScreen.tab.${item}`) }}
      </TabsTrigger>
    </TabsList>
  </TabsRoot>
</template>
