<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { formatDateTime } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'

import SettingsCard from './SettingsCard.vue'

/**
 * Whether the phone lets the app read and whether anything comes: one plain line, the button to the system settings, and
 * what to do when the system refuses (an app installed from a file) or keeps the listener asleep (Xiaomi and others).
 */
const props = defineProps<{ state: BankPushState }>()
const emit = defineEmits<{ open: [] }>()
const { t } = useI18n()
const status = computed(() => {
  if (!props.state.granted) return { text: t('bankPush.access.none'), tone: 'text-warning' }
  if (!props.state.connected) return { text: t('bankPush.access.asleep'), tone: 'text-warning' }
  return { text: t('bankPush.access.works'), tone: 'text-money-income' }
})
const last = computed(() =>
  props.state.last_capture
    ? t('bankPush.access.last', { when: formatDateTime(props.state.last_capture) })
    : t('bankPush.access.never'),
)
</script>

<template>
  <SettingsCard :title="t('bankPush.access.title')">
    <div class="grid gap-3 py-3">
      <div class="flex items-center justify-between gap-3">
        <div class="grid min-w-0 gap-0.5">
          <span class="text-base font-medium" :class="status.tone" data-bank-access>{{ status.text }}</span>
          <span v-if="props.state.granted" class="text-sm text-muted-foreground">{{ last }}</span>
          <span v-if="props.state.dropped > 0" class="text-sm text-warning" data-bank-dropped>
            {{ t('bankPush.access.dropped', { count: props.state.dropped }) }}
          </span>
        </div>
        <Button :variant="props.state.granted ? 'outline' : 'default'" size="sm" class="shrink-0" data-bank-access-open @click="emit('open')">
          {{ t(props.state.granted ? 'bankPush.access.manage' : 'bankPush.access.allow') }}
        </Button>
      </div>
      <p v-if="!props.state.granted" class="text-sm text-muted-foreground" data-bank-restricted>{{ t('bankPush.access.restricted') }}</p>
      <p v-else class="text-sm text-muted-foreground">{{ t('bankPush.access.battery') }}</p>
    </div>
  </SettingsCard>
</template>
