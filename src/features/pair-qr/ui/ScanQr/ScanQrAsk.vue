<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Camera, CameraOff } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'

/** Before the camera opens: why it is needed, or why it is off (without the «type the code» hint when there is no code card). */
const props = withDefaults(defineProps<{ kind: 'ask' | 'denied' | 'permanent'; codeCard?: boolean }>(), { codeCard: true })
const emit = defineEmits<{ allow: []; settings: [] }>()
const { t } = useI18n()
const text = computed(() => (props.kind === 'ask' || props.codeCard ? `pairQr.scan.${props.kind}` : `pairQr.scan.${props.kind}NoCode`))
</script>

<template>
  <div class="flex flex-col items-center gap-3 text-center">
    <component :is="kind === 'ask' ? Camera : CameraOff" class="size-8 text-muted-foreground" aria-hidden="true" />
    <p class="text-sm text-muted-foreground">{{ t(text) }}</p>
    <Button v-if="kind !== 'permanent'" data-pair-allow @click="emit('allow')">
      {{ kind === 'ask' ? t('pairQr.scan.allow') : t('pairQr.scan.askAgain') }}
    </Button>
    <Button v-if="kind === 'permanent'" data-pair-settings @click="emit('settings')">{{ t('pairQr.scan.openSettings') }}</Button>
  </div>
</template>
