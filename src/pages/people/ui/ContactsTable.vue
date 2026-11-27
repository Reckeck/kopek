<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { countryName } from '@/features/contact-edit'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import type { UiAction } from '@/shared/ui/context-menu'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

import type { ContactLayout, ContactSection } from '../lib/contact-sections'
import type { ContactListRow } from '../lib/contacts-list'
import ContactsGroupHeader from './ContactsGroupHeader.vue'
import ContactsLayoutToggle from './ContactsLayoutToggle.vue'
import { contactLine } from '../lib/contact-line'

/**
 * «Контакты» of the desktop (board 850008): a card with one table — «Контакт» (the name 14 Medium over «вид · группа»
 * 12), «Страна», «ИНН / VAT», «Договоры» («—» until documents) and «Долг» (signed, green when they owe me, red when I
 * owe them). «По группам» (owner 27.11, Q31) nests the rows under sticky group headers that fold. A row picks the
 * contact for the panel; ↑ / ↓ move between rows.
 */
const props = defineProps<{
  sections: ContactSection[]
  grouped: boolean
  collapsed: string[]
  actionsOf: (section: ContactSection) => UiAction[]
  currency: string
  picked: string
}>()
const emit = defineEmits<{ select: [id: string]; toggle: [group: string] }>()
/** «По группам / Списком» in the card's head (the phone has it under the chips). */
const layout = defineModel<ContactLayout>('layout', { required: true })
const { t, locale } = useI18n()

/** «Страна» 76, «ИНН / VAT» 104, «Договоры» 70 (board 850008); a narrow card (the panel open at 1280) hides them. */
const EXTRA = [
  { key: 'country', width: 'w-23' },
  { key: 'taxId', width: 'w-30' },
  { key: 'contracts', width: 'w-21.5' },
] as const
function extra(row: ContactListRow, key: (typeof EXTRA)[number]['key']) {
  if (key === 'country') return countryName(row.country, locale.value) || '—'
  if (key === 'taxId') return row.taxId || '—'
  return '—'
}
const line = (row: ContactListRow) => contactLine(row, t, !props.grouped)
/** ↑ / ↓ go to the row above or below. */
function move(event: KeyboardEvent) {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  const buttons = [...(event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[data-contacts-pick]')]
  const index = buttons.indexOf(document.activeElement as HTMLElement)
  const next = buttons[index + (event.key === 'ArrowDown' ? 1 : -1)]
  if (!next) return
  event.preventDefault()
  next.focus()
}
const open = (section: ContactSection) => !props.grouped || !props.collapsed.includes(section.group)
const HIDE = '@max-[40rem]:hidden'
const HEAD = 'h-7 px-0 pb-1 text-xs font-medium text-muted-foreground'
const CELL = 'px-0 pt-2.5 pb-2.5 align-top text-sm font-medium tabular-nums'
</script>

<template>
  <!-- `overflow-clip`, not `hidden`: the card still rounds its corners but is no scroll box, so group headers stick. -->
  <Card flush class="min-w-0 overflow-clip @container" data-tour="contacts-groups" data-contacts-table>
    <div class="flex items-center justify-between gap-3 px-4 pt-3 pb-1">
      <h3 class="text-base font-medium">{{ t('peopleScreen.contactsTitle') }}</h3>
      <ContactsLayoutToggle v-model="layout" />
    </div>
    <div class="pb-3">
      <Table container-class="overflow-visible">
        <TableHeader>
          <TableRow class="hover:bg-transparent">
            <TableHead :class="[HEAD, 'pl-4']">{{ t('contactsScreen.column.contact') }}</TableHead>
            <TableHead v-for="column in EXTRA" :key="column.key" :class="[HEAD, column.width, HIDE, 'pl-4 text-right']">
              {{ t(`contactsScreen.column.${column.key}`) }}
            </TableHead>
            <TableHead :class="[HEAD, 'w-29 pr-4 pl-4 text-right']">{{ t('contactsScreen.column.debt') }}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody v-for="section in props.sections" :key="section.group" :data-contacts-section="section.group" @keydown="move">
          <TableRow v-if="props.grouped" class="hover:bg-transparent">
            <TableCell :colspan="5" class="sticky top-0 z-sticky bg-card p-0">
              <ContactsGroupHeader
                :section="section"
                :currency="props.currency"
                :collapsed="!open(section)"
                :actions="props.actionsOf(section)"
                @toggle="emit('toggle', section.group)"
              />
            </TableCell>
          </TableRow>
          <template v-if="open(section)">
            <!-- A right click (a long press on touch): the contact's actions; «Открыть» picks it for the panel. -->
            <EntityMenu
              v-for="row in section.rows"
              :key="row.id"
              :target="{ kind: 'contact', id: row.id }"
              :title="row.name"
              :description="line(row)"
              :open="() => emit('select', row.id)"
            >
              <TableRow
                :data-state="row.id === props.picked ? 'selected' : undefined"
                class="cursor-pointer"
                :data-contacts-row="row.id"
                @click="emit('select', row.id)"
              >
                <TableCell class="max-w-0 p-0 align-top">
                  <Button
                    variant="ghost"
                    size="block"
                    class="grid h-auto w-full justify-items-start gap-0 rounded-none px-4 py-2.5 text-left font-normal hover:bg-transparent active:bg-transparent"
                    :aria-pressed="row.id === props.picked"
                    data-contacts-pick
                    @click.stop="emit('select', row.id)"
                  >
                    <span class="max-w-full truncate text-sm font-medium">{{ row.name }}</span>
                    <span class="max-w-full truncate text-xs text-muted-foreground">{{ line(row) }}</span>
                  </Button>
                </TableCell>
                <TableCell
                  v-for="column in EXTRA"
                  :key="column.key"
                  :class="[CELL, HIDE, 'pl-4 text-right', extra(row, column.key) === '—' && 'text-muted-foreground']"
                  :data-contacts-cell="column.key"
                >
                  {{ extra(row, column.key) }}
                </TableCell>
                <TableCell :class="[CELL, 'pr-4 pl-4 text-right']">
                  <Money v-if="row.net" :amount="row.net" :currency="props.currency" :decimals="0" colored />
                  <span v-else class="text-muted-foreground">—</span>
                </TableCell>
              </TableRow>
            </EntityMenu>
          </template>
        </TableBody>
      </Table>
    </div>
  </Card>
</template>
