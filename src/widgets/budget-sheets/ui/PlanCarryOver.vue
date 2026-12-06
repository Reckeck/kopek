<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { SwitchRow } from '@/shared/ui/switch-row'

/** «Остаток месяца»: what a month leaves joins the next one; a field of the plan's draft (stored on «Применить»). */
const carry = defineModel<boolean>({ required: true })
const { t } = useI18n()
</script>

<template>
  <SwitchRow id="carry-over" v-model="carry" plain :label="t('carry.label')" :hint="t('money.plan.carryPrompt')" data-tour="carry-over" />
</template>
