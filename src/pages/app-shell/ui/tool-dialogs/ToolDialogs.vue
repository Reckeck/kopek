<script setup lang="ts">
import { AgentApprovalHost } from '@/features/agent-approval'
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
  <!-- An agent's change waiting for «Разрешить» (spec vault-cli E7): over any page while the vault is open. -->
  <AgentApprovalHost />
</template>
