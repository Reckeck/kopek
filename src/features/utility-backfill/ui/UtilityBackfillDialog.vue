<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { CheckCheck } from 'lucide-vue-next'

import { formatMonthKey } from '@/shared/lib/format'
import { currentPeriodOf } from '@/shared/lib/utility-period'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { EmptyState } from '@/shared/ui/empty-state'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { MonthPicker } from '@/shared/ui/month-picker'

import { useUtilityBackfill } from '../model/use-utility-backfill'
import BackfillRows from './BackfillRows.vue'

/**
 * «Посчитать показания по оплатам» (M5): the past paid months without a reading and the reading each would get;
 * a meter with no reading asks for one to start from. Nothing is written before «Записать».
 */
const props = defineProps<{ item: UtilityItem | null }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const { startPeriod, startValue, needsStart, lines, loaded, form, apply, run } = useUtilityBackfill(toRef(props, 'item'), open)
const unit = computed(() => (props.item && 'metered' in props.item.kind ? props.item.kind.metered.unit : ''))
const empty = computed(() => loaded.value && !lines.value.length && !needsStart.value)
</script>

<template>
  <Dialog
    v-model:open="open"
    plain
    size="sheet"
    overlay="utility-backfill"
    :title="t('utilityBackfill.title', { name: props.item?.name ?? '' })"
    :description="t('utilityBackfill.description')"
  >
    <form id="utility-backfill-form" class="grid gap-3" data-utility-backfill @submit.prevent="run($event)">
      <template v-if="needsStart">
        <p class="text-sm text-muted-foreground" data-backfill-needs-start>{{ t('utilityBackfill.needsStart') }}</p>
        <FormField for="backfill-start-value" :label="t('utilityBackfill.startValue', { unit })" required :error="form.error('start')">
          <Input id="backfill-start-value" v-model="startValue" inputmode="decimal" class="text-right" data-backfill-start-value />
        </FormField>
        <div class="flex min-h-11 items-center justify-between gap-3 border-b border-border py-1.5">
          <span class="text-body text-muted-foreground">{{ t('utilityBackfill.startPeriod') }}</span>
          <MonthPicker v-model="startPeriod" :label="formatMonthKey(startPeriod)" :title="t('utilityBackfill.startPeriod')" :max="currentPeriodOf(new Date())" />
        </div>
      </template>
      <EmptyState
        v-if="empty"
        compact
        :icon="CheckCheck"
        :title="t('utilityBackfill.empty')"
        :description="t('utilityBackfill.emptyHint')"
        data-backfill-empty
      />
      <BackfillRows v-else :lines="lines" :unit="unit" :currency="props.item?.currency ?? ''" />
      <p v-if="form.error('rows')" class="text-sm text-destructive" role="alert" data-invalid>{{ form.error('rows') }}</p>
    </form>
    <template #footer>
      <Button
        size="lg"
        type="submit"
        form="utility-backfill-form"
        class="w-full"
        :loading="apply.isPending.value"
        data-backfill-save
      >
        {{ t('utilityBackfill.save') }}
      </Button>
    </template>
  </Dialog>
</template>
