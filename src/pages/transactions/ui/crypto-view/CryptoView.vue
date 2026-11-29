<script setup lang="ts">
import { CryptoOperations } from '@/widgets/crypto-operations'

/**
 * «Операции» › «Крипто» (`?view=crypto`, Q49): the operations of every followed address in one list; the view exists
 * only while the crypto module shows. A thin composition: the list is the widget (it says where the operations come from).
 */
</script>

<template>
  <div class="grid gap-4" data-ops-view="crypto">
    <CryptoOperations />
  </div>
</template>
