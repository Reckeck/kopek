<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import { assetClassName } from '@/entities/asset-class'
import { AssetClassDialog, useAssetClassAssign } from '@/features/asset-class-edit'
import { useAssetClasses, useEmergencyStatus } from '@/shared/api/queries'
import { OptionPicker } from '@/shared/ui/option-picker'

import SettingsRow from './SettingsRow.vue'

/**
 * «Корзина» of an account: the part of the portfolio its assets count in (saved at once, «Отменить» in the toast), and
 * «Корзины и доли ›» that renames the baskets and sets their target shares. A fund account stays outside the baskets.
 */
const props = defineProps<{ store: Store }>()
const { t } = useI18n()
const view = useAssetClasses()
const fund = useEmergencyStatus()
const assign = useAssetClassAssign()
const editing = ref(false)

const inFund = computed(() => fund.data.value?.fund.scope.store_ids.includes(props.store.id) ?? false)
const options = computed(() => [
  { value: '', label: inFund.value ? t('assetClass.store.fund') : t('assetClass.none') },
  ...(view.data.value?.classes ?? []).map((cls) => ({ value: cls.id, label: assetClassName(cls, t) })),
])
function pick(classId: string) {
  assign.mutate({
    target: { kind: 'store', store_id: props.store.id },
    classId: classId || null,
    previous: props.store.asset_class ?? null,
  })
}
</script>

<template>
  <div class="grid" data-asset-class-rows data-tour="account-settings-asset-class">
    <OptionPicker
      variant="row"
      :label="t('assetClass.store.label')"
      :title="t('assetClass.store.label')"
      :options="options"
      :model-value="inFund ? '' : (props.store.asset_class ?? '')"
      :disabled="inFund || assign.isPending.value || props.store.archived"
      data-asset-class-pick
      @update:model-value="pick"
    />
    <SettingsRow :label="t('assetClass.dialog.title')" data-asset-class-edit @click="editing = true" />
    <AssetClassDialog v-model:open="editing" :view="view.data.value" />
  </div>
</template>
