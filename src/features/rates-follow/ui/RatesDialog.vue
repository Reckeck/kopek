<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { ratesOpen } from '@/shared/lib/tools'
import { Dialog } from '@/shared/ui/dialog'

import RatesBody from './RatesBody.vue'

/**
 * «Курсы» (owner, 27.11, Q20; 2026-12-02: a dialog, not a page): the followed currencies, then the coins while the
 * crypto module shows, each with its rate and day change; «Обновлено …» under them. The list is the app's one
 * favourites list: the ★ in pickers and the conversions under an amount read it. A bottom sheet on a phone. The body
 * is made when the dialog opens, so the rate table is not read at the start.
 */
const { t } = useI18n()
</script>

<template>
  <Dialog v-model:open="ratesOpen" :title="t('settingsRates.title')" size="form" overlay="rates">
    <RatesBody />
  </Dialog>
</template>
