<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

/**
 * The frame every goal form shares (Q116): the fields as a sentence (the slot), the name — the human default, editable —
 * the summary line, then «Сохранить» and «Проверить» of one height. «Удалить» is the host's «⋯» (`AutomationGoalForm.remove`).
 */
const props = defineProps<{
  formId: string
  summary: string
  placeholder: string
  saving: boolean
  checking?: boolean
  /** «Проверить» plays it on a copy; `false` hides it where the engine has no dry run. */
  checkable: boolean
  /** A reminder is named by its own text: no separate name field. */
  nameless?: boolean
}>()
const name = defineModel<string>('name', { required: true })
const emit = defineEmits<{ save: [event: Event]; check: [] }>()
defineSlots<{ default(): unknown; after?(): unknown }>()
const { t } = useI18n()
</script>

<template>
  <form :id="props.formId" class="grid grid-cols-[minmax(0,1fr)] gap-4 pt-1 pb-4" data-goal-form novalidate @submit.prevent="emit('save', $event)">
    <slot />
    <FormField v-if="!props.nameless" :for="`${props.formId}-name`" :label="t('automationGoals.name.label')" data-tour="goal-name">
      <Input :id="`${props.formId}-name`" v-model="name" :placeholder="props.placeholder" data-goal-name />
    </FormField>
    <p class="min-h-5 text-sm text-muted-foreground" data-goal-summary>{{ props.summary }}</p>
    <div class="flex items-center gap-2" data-tour="goal-actions">
      <Button type="submit" class="h-10 flex-1" :loading="props.saving" data-goal-save>{{ t('actions.save') }}</Button>
      <Button
        v-if="props.checkable"
        type="button"
        variant="outline"
        class="h-10 flex-1"
        :loading="props.checking"
        data-goal-check
        @click="emit('check')"
      >
        {{ t('automationGoals.check') }}
      </Button>
    </div>
    <slot name="after" />
  </form>
</template>
