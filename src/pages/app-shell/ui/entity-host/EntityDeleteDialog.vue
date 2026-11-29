<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { useHeldWhileClosed } from '@/shared/lib/close-reset'
import { ConfirmDialog } from '@/shared/ui/confirm-dialog'

import { useEntityDelete } from './use-entity-delete'

/** «Удалить «…»?» for what a menu or a card deletes where the core keeps no undo; mounted once in the shell. */
const { t } = useI18n()
const del = useEntityDelete()
/** The closing dialog keeps its words while it fades. */
const held = useHeldWhileClosed(del.open, () => ({ request: del.request.value, description: del.description.value }))
</script>

<template>
  <ConfirmDialog
    v-model:open="del.open.value"
    overlay="entity-delete"
    :title="t('actions.confirmDeleteNamed', { name: held?.request?.title ?? '' })"
    :description="held?.description ?? ''"
    :pending="del.pending.value"
    @confirm="del.confirm"
  />
</template>
