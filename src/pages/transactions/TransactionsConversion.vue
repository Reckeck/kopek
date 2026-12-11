<script setup lang="ts">
import { ConversionReportView } from '@/widgets/conversion-report'

import { useConversionUrl } from './model/use-conversion-url'

/** «Конвертация»: what paying in another currency cost; the period and the account live in the address. */
const { range, account, standard } = useConversionUrl()
</script>

<template>
  <ConversionReportView v-model:range="range" v-model:account="account" :default-range="standard" />
</template>
