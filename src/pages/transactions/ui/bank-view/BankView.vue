<script setup lang="ts">
import { BankInbox } from '@/widgets/bank-inbox'

/** «Операции» › «Из банка» (`?view=bank`): shows while a bank is read on this phone or something still waits. */
</script>

<template>
  <div class="grid gap-4" data-ops-view="bank">
    <BankInbox />
  </div>
</template>
