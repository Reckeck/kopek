<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Pause, Pencil, Play, Plus } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

/**
 * The goal's pills (boards 529264, 995356), under its card: «Отложить» puts a sum aside in its wallet (off without a
 * wallet or while paused — off, not hidden, so nothing moves), «Пауза» takes it out of the plan («Возобновить» puts it
 * back), «Изменить» opens its editor.
 */
const props = defineProps<{ active: boolean; canTopUp: boolean; pausing: boolean }>()
const emit = defineEmits<{ topUp: []; pause: []; edit: [] }>()
const { t } = useI18n()
const PILL = 'h-9 bg-card px-3 text-sm'
</script>

<template>
  <div class="flex flex-wrap gap-2" data-tour="goal-actions" data-goal-actions>
    <Button variant="chip" :class="PILL" :disabled="!props.canTopUp" data-goal-top-up @click="emit('topUp')">
      <Plus class="size-4.5" />{{ t('goalCard.topUp') }}
    </Button>
    <Button variant="chip" :class="PILL" :disabled="props.pausing" data-goal-pause @click="emit('pause')">
      <component :is="props.active ? Pause : Play" class="size-4.5" />{{ props.active ? t('goalScreen.pause') : t('goalCard.resume') }}
    </Button>
    <Button variant="chip" :class="PILL" data-goal-edit @click="emit('edit')">
      <Pencil class="size-4.5" />{{ t('actions.edit') }}
    </Button>
  </div>
</template>
