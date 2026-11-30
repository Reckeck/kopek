<script setup lang="ts">
import { SwitchRow } from '@/shared/ui/switch-row'

import SettingsCard from './SettingsCard.vue'

/** A block of «Налоги и отчётность» while it is off (board «Taxes setup — off»): its title and one switch. */
defineProps<{ id: string; title: string; label: string; hint: string; disabled?: boolean }>()
const emit = defineEmits<{ on: [] }>()
</script>

<template>
  <SettingsCard :title="title">
    <div class="py-3">
      <SwitchRow
        :id="id"
        plain
        :model-value="false"
        :disabled="disabled"
        :label="label"
        :hint="hint"
        label-class="text-base font-medium"
        @update:model-value="(on: boolean) => on && emit('on')"
      />
    </div>
  </SettingsCard>
</template>
