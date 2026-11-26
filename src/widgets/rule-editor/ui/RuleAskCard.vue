<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Card } from '@/shared/ui/card'
import { SwitchRow } from '@/shared/ui/switch-row'

/** «Спрашивать «да» перед записью» on a card of its own (the rule page, boards 484035 and 1030590). */
const asks = defineModel<boolean>({ required: true })
defineProps<{ disabled?: boolean }>()
const { t } = useI18n()
</script>

<template>
  <Card flush>
    <div class="px-4 py-2">
      <SwitchRow id="rule-asks" v-model="asks" plain :disabled="disabled" class="border-b border-border py-2" :label="t('rule.asks')" label-class="text-body!" />
    </div>
  </Card>
</template>
