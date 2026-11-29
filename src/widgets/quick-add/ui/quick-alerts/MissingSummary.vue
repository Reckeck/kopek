<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CircleAlert } from 'lucide-vue-next'

import { Alert, AlertDescription } from '@/shared/ui/alert'

/**
 * After a failed save on a desktop: one line at the top of the form (board 1086169), the messages
 * themselves stay under the fields. A phone's sheet has no room for it: the fields say it alone.
 */
const props = defineProps<{ shown: boolean }>()
const { t } = useI18n()
</script>

<template>
  <Alert v-if="props.shown" variant="destructive" class="items-center *:data-[slot=alert-description]:text-foreground" data-quick-missing>
    <CircleAlert />
    <AlertDescription>{{ t('validation.summary') }}</AlertDescription>
  </Alert>
</template>
