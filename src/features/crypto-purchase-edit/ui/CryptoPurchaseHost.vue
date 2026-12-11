<script setup lang="ts">
import { purchaseDetail, purchaseFormOpen } from '../model/purchase-request'
import CryptoPurchaseDialog from './CryptoPurchaseDialog.vue'

/** The one purchase form of a screen, opened by `useCryptoPurchaseActions`. */
</script>

<template>
  <CryptoPurchaseDialog v-if="purchaseDetail" :key="purchaseDetail.row.id" v-model:open="purchaseFormOpen" :detail="purchaseDetail" />
</template>
