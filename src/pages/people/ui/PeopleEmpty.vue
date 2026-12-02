<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Users } from 'lucide-vue-next'

import { useAreas } from '@/shared/lib/areas'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'

/**
 * «Никто никому не должен» (boards 400844, 1047755): no debt either way and no open event. The first steps: «Разделить
 * расход» starts a spending, «Новое событие» (`event`) opens the new event's sheet.
 */
const emit = defineEmits<{ event: [] }>()
const { t } = useI18n()
const areas = useAreas()
</script>

<template>
  <EmptyState
    class="mt-8 border-transparent bg-transparent md:mt-16"
    :icon="Users"
    :title="t('peopleScreen.empty.title')"
    :description="t('peopleScreen.empty.description')"
    data-people-empty
  >
    <div class="flex flex-wrap justify-center gap-2">
      <Button variant="outline" data-people-empty-split @click="openQuickAdd({ kind: 'payment' })">{{ t('peopleScreen.split') }}</Button>
      <Button v-if="areas.on.value.advanced" variant="outline" data-people-empty-event @click="emit('event')">{{ t('eventScreen.new.title') }}</Button>
    </div>
  </EmptyState>
</template>
