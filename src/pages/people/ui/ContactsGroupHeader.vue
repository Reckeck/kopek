<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { ActionMenu } from '@/shared/ui/action-menu'
import { Button } from '@/shared/ui/button'
import type { UiAction } from '@/shared/ui/context-menu'
import { RowMenu } from '@/shared/ui/row-menu'

import type { ContactSection } from '../lib/contact-sections'

/**
 * A group's header on «Контакты» «по группам» (owner 27.11, Q31): «Семья · 2 · долг +53 $», a press folds or unfolds
 * the group; its actions (rename, move all, ungroup) are on «⋯», a right click and a long press.
 */
const props = defineProps<{ section: ContactSection; currency: string; collapsed: boolean; actions: UiAction[] }>()
const emit = defineEmits<{ toggle: [] }>()
const { t } = useI18n()
const name = computed(() => props.section.group || t('contactsGroups.none'))
</script>

<template>
  <RowMenu :actions="props.actions" :sheet="{ title: name }">
    <div class="flex min-h-11 items-center gap-1 bg-card pr-2" :data-contacts-group-header="props.section.group">
      <Button
        variant="ghost"
        size="block"
        class="h-auto min-w-0 flex-1 justify-start gap-2 rounded-none px-4 py-2.5 text-left font-normal hover:bg-transparent active:bg-transparent"
        :aria-expanded="!props.collapsed"
        data-contacts-group-toggle
        @click="emit('toggle')"
      >
        <ChevronDown class="size-4 shrink-0 text-muted-foreground transition-transform" :class="props.collapsed && '-rotate-90'" />
        <span class="min-w-0 truncate text-sm font-medium">
          {{ name }}<span class="text-muted-foreground"> · {{ props.section.rows.length }}</span>
          <template v-if="props.section.net">
            <span class="text-muted-foreground"> · {{ t('contactsGroups.debt') }} </span>
            <Money class="ml-1" :amount="props.section.net" :currency="props.currency" :decimals="0" colored />
          </template>
        </span>
      </Button>
      <ActionMenu v-if="props.actions.length" :actions="props.actions" :label="t('contactsGroups.menu', { name })" :sheet="{ title: name }" />
    </div>
  </RowMenu>
</template>
