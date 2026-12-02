<script setup lang="ts">
import { ConverterDialog } from '@/features/currency-convert'
import { RatesDialog } from '@/features/rates-follow'

import { CalculatorDialog } from './calculator'
import { ToolsDialog } from './tools'
</script>

<template>
  <!-- The small tools of the profile menu (owner, 2026-12-02: pop-ups, not pages), each opened by a flag of `shared/lib`. -->
  <ToolsDialog />
  <CalculatorDialog />
  <ConverterDialog />
  <RatesDialog />
</template>
