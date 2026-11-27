<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { CircleAlert } from 'lucide-vue-next'

import { errorReason } from '@/shared/lib/notify'
import { Alert, AlertDescription } from '@/shared/ui/alert'
import { Button } from '@/shared/ui/button'

/**
 * The save did not go through (boards 400984, 1047929): said at the top of the form, where the
 * action is — the reason, that nothing typed is lost, and «Повторить».
 */
const props = defineProps<{ error: unknown }>()
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()
const reason = computed(() => errorReason(props.error))
</script>

<template>
  <Alert variant="destructive" class="*:data-[slot=alert-description]:text-foreground" data-quick-save-failed>
    <CircleAlert />
    <AlertDescription class="flex items-start justify-between gap-3">
      <span>{{ t('quickAdd.saveFailed', { reason }) }}</span>
      <Button type="button" variant="link" size="sm" class="h-auto shrink-0 px-0 font-medium text-foreground" @click="emit('retry')">
        {{ t('quickAdd.retry') }}
      </Button>
    </AlertDescription>
  </Alert>
</template>
