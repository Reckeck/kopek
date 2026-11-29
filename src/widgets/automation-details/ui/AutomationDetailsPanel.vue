<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { ActionMenu } from '@/shared/ui/action-menu'
import { DetailPanel } from '@/shared/ui/detail-panel'

import AutomationCard from './AutomationCard.vue'

/**
 * A rule's card in the sticky detail panel beside «Правила и схемы» on a desktop (owner, 28.11): its «Когда / Тогда»,
 * its last runs and «Изменить» (the builder in place), «Выключить», «Удалить». «×» and Esc close it.
 */
const props = defineProps<{ automationId: string; editRule?: (id: string) => void }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
</script>

<template>
  <DetailPanel
    :content-key="props.automationId"
    :aria-label="t('automationCard.title')"
    class="flex flex-col"
    data-automation-card
    :data-entity-card="`automation:${props.automationId}`"
    @close="emit('close')"
  >
    <AutomationCard :automation-id="props.automationId" open :edit-rule="props.editRule" @close="emit('close')">
      <template #head="{ title, menu }">
        <header class="flex shrink-0 items-center gap-1 px-6 pt-4 pb-3 pe-14">
          <h2 class="min-w-0 flex-1 truncate text-lg font-semibold">{{ title }}</h2>
          <ActionMenu v-if="menu.length" :actions="menu" :label="t('automations.actions')" data-automation-card-actions />
        </header>
      </template>
    </AutomationCard>
  </DetailPanel>
</template>
