<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Play } from 'lucide-vue-next'

import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'

/**
 * «Сохранить» / «Проверить» / «Открыть схемой» under the rule (boards 485768, 484035). A rule the
 * rows cannot hold (`locked`) offers «Изменить» instead of saving: it opens the scheme.
 */
const props = defineProps<{ locked?: boolean; saving?: boolean; checking?: boolean; scheme?: boolean }>()
const emit = defineEmits<{ save: []; check: []; scheme: [] }>()
const { t } = useI18n()
</script>

<template>
  <ButtonRow :stack="props.scheme" class="gap-3 [&>*]:h-11" data-tour="rule-actions">
    <Button class="min-w-0" :disabled="props.saving" @click="props.locked ? emit('scheme') : emit('save')">
      {{ props.locked ? t('actions.edit') : t('actions.save') }}
    </Button>
    <Button variant="outline" :disabled="props.checking || props.locked" @click="emit('check')">
      <Play class="size-4" />
      {{ t('rule.check') }}
    </Button>
    <Button v-if="props.scheme" variant="outline" @click="emit('scheme')">{{ t('rule.openScheme') }}</Button>
  </ButtonRow>
</template>
