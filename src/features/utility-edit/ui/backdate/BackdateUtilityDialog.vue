<script setup lang="ts">
import { computed, toRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { ComboStoreNodeSelect } from '@/entities/store'
import { useStoreTree } from '@/shared/api/queries'
import { flattenStoreTree } from '@/shared/lib/store-tree'
import { formatMonthKey } from '@/shared/lib/format'
import { shiftPeriod } from '@/shared/lib/utility-period'
import { Button } from '@/shared/ui/button'
import { Checkbox } from '@/shared/ui/checkbox'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Label } from '@/shared/ui/label'
import { MonthPicker } from '@/shared/ui/month-picker'
import { PropertyInfo } from '@/shared/ui/property-info'

import { useBackdateUtility } from '../../model/use-backdate-utility'
import BackdateMonthRow from './BackdateMonthRow.vue'

/**
 * «За прошлые месяцы…» (owner Q93b, 29.11: utilities entered back-dated when data moves from elsewhere): pick the
 * first month, type each month's reading or amount; «Записать» books a payment per month not paid yet, dated in it and
 * priced as the item was then, or only the readings. The toast offers «Отменить».
 */
const props = defineProps<{ item: UtilityItem | null }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const item = toRef(props, 'item')
const state = useBackdateUtility(item, open)
const { current, from, readingsOnly, storeId, rows, metered, zones, needsStore, form, run } = state
const tree = useStoreTree()
const nodes = computed(() => flattenStoreTree(tree.data.value ?? []).filter((node) => !node.store.archived && node.store.kind !== 'property'))
const unit = computed(() => (props.item && 'metered' in props.item.kind ? props.item.kind.metered.unit : ''))
const latest = shiftPeriod(current, -1)
/** The columns' heads: the unit or each zone of a meter, the currency of a fixed bill. */
const heads = computed(() =>
  metered.value ? zones.value.map((zone) => zone || unit.value) : [(props.item?.currency ?? '').toUpperCase()],
)

function submit(event?: Event) {
  form.submit(() => run.mutate(), event)
}
</script>

<template>
  <Dialog
    overlay="utility-backdate"
    v-model:open="open"
    plain
    size="sheet"
    :title="t('utilityBackdate.title', { name: props.item?.name ?? '' })"
    :description="t('utilityBackdate.description')"
  >
    <form id="utility-backdate-form" class="grid" data-utility-backdate data-tour="utility-backdate" @submit.prevent="submit($event)">
      <div class="flex min-h-11 items-center justify-between gap-3 border-b border-border py-1.5">
        <span class="text-body text-muted-foreground">{{ t('utilityBackdate.from') }}</span>
        <MonthPicker v-model="from" :label="formatMonthKey(from)" :title="t('utilityBackdate.from')" :max="latest" data-backdate-from />
      </div>
      <div class="flex justify-end gap-1.5 pt-2 text-xs text-muted-foreground" aria-hidden="true">
        <span v-for="head in heads" :key="head" class="w-24 truncate text-right md:w-28">{{ head }}</span>
      </div>
      <BackdateMonthRow
        v-for="row in rows"
        :key="row.period"
        :row="row"
        :zones="zones"
        :metered="metered"
        :unit="unit"
        :currency="props.item?.currency ?? ''"
        :error="form.error"
      />
      <Label v-if="metered" for="utility-backdate-readings-only" class="flex min-h-12 cursor-pointer items-center justify-between gap-3 border-b border-border">
        <PropertyInfo :label="t('utilityBackdate.readingsOnly')" :info="t('utilityBackdate.readingsOnlyInfo')" label-class="text-body font-normal" />
        <Checkbox id="utility-backdate-readings-only" v-model="readingsOnly" data-backdate-readings-only />
      </Label>
      <FormField v-if="needsStore" for="utility-backdate-store" class="pt-3" :label="t('utilityBackdate.store')" required :error="form.error('store')">
        <ComboStoreNodeSelect id="utility-backdate-store" v-model="storeId" :nodes="nodes" :placeholder="t('utilityBackdate.store')" />
      </FormField>
    </form>
    <template #footer>
      <Button type="submit" form="utility-backdate-form" class="h-11 w-full text-base" :loading="run.isPending.value" data-backdate-save>
        {{ t('utilityBackdate.save') }}
      </Button>
    </template>
  </Dialog>
</template>
