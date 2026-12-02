<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { calculatorOpen } from '@/shared/lib/tools'
import { Dialog } from '@/shared/ui/dialog'

import CalculatorBody from './CalculatorBody.vue'

/**
 * «Калькулятор накоплений» (owner, 2026-12-02: a dialog, not a page): saved calculations, what to find, the result
 * and the year table, opened from the profile menu's tools, Ctrl K or a link to a scenario. A bottom sheet on a
 * phone. The body is made when the dialog opens.
 */
const { t } = useI18n()
</script>

<template>
  <Dialog v-model:open="calculatorOpen" :title="t('tools.calculator')" size="lg" overlay="calculator">
    <CalculatorBody />
  </Dialog>
</template>
