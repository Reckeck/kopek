<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { localDate } from '@/shared/lib/planning'
import { DateTimePicker } from '@/shared/ui/date-time-picker'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'

/** «Изменить дату» of the picked operations (boards 372710, 1132174): one day for all, each keeps its time. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ count: number; pending: boolean }>()
const emit = defineEmits<{ pick: [day: string] }>()
const { t } = useI18n()
const day = ref(localDate(new Date()))
watch(open, (isOpen) => {
  if (isOpen) day.value = localDate(new Date())
})
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="bulk-date"
    :title="t('bulk.dateTitle', { count: props.count })"
    size="sm"
    form-id="bulk-date-form"
    :submit-label="t('bulk.dateApply')"
    :pending="props.pending"
    @submit="emit('pick', day)"
  >
    <FormField for="bulk-date-day" :label="t('bulk.dateDay')" required :hint="t('bulk.dateHint')">
      <DateTimePicker id="bulk-date-day" v-model="day" required data-bulk-date-day />
    </FormField>
  </FormDialog>
</template>
