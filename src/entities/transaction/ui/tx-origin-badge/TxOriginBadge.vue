<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Download, Percent, Zap } from 'lucide-vue-next'

import { useIsPhone } from '@/shared/lib/phone'
import { Badge } from '@/shared/ui/badge'

import { txOriginMark } from '../../lib/tx-origin'
import { TX_TAG_CLASS } from '../transaction-row/transaction-row.constants'

/**
 * The tag of an operation the app made (Q111): «авто» for an automation or a scheme, «начислено» for a deposit's
 * interest, «импорт» for an exchange import; nothing for one entered by hand. One place for every row and list.
 * On a phone it is the icon alone, so the row's title keeps its room.
 */
const props = defineProps<{ tx: Transaction }>()

const ICONS = { automation: Zap, interest: Percent, import: Download } as const

const { t } = useI18n()
const phone = useIsPhone()
const mark = computed(() => txOriginMark(props.tx))
</script>

<template>
  <Badge
    v-if="mark"
    variant="secondary"
    :class="TX_TAG_CLASS"
    :title="t(`txOrigin.title.${mark.kind}`)"
    :aria-label="t(`txOrigin.title.${mark.kind}`)"
    :data-tx-origin="mark.kind"
    :data-tx-auto="mark.kind === 'automation' ? '' : undefined"
  >
    <component :is="ICONS[mark.kind]" v-if="phone" class="size-3" aria-hidden="true" />
    <template v-else>{{ t(`txOrigin.badge.${mark.kind}`) }}</template>
  </Badge>
</template>
