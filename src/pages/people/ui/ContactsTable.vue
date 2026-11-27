<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { EntityMenu } from '@/shared/ui/entity-menu'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'

import type { ContactListRow } from '../lib/contacts-list'
import PeopleCardHeader from './PeopleCardHeader.vue'

/**
 * «Контакты» of the desktop (board 850008): a card with one table — «Контакт» (the name 14 Medium over «вид · группа»
 * 12) and «Долг» (signed, green when they owe me, red when I owe them, «—» without one); the header 12 Medium muted,
 * rows 56 with the values on the name's line; «Страна», «ИНН / VAT» and «Договоры» between them. A row picks the contact for the
 * panel (filled across the card's width while picked); ↑ / ↓ move between rows.
 */
const props = defineProps<{ rows: ContactListRow[]; currency: string; picked: string }>()
const emit = defineEmits<{ select: [id: string] }>()
const { t } = useI18n()

/**
 * «Страна» 76, «ИНН / VAT» 104, «Договоры» 70 (board 850008, each with a 16 gap before it): «—» until the typed
 * contact fields land (documents come later still). A narrow card (the panel open at 1280) keeps the name and the debt.
 */
const EXTRA = [
  { key: 'country', width: 'w-23' },
  { key: 'taxId', width: 'w-30' },
  { key: 'contracts', width: 'w-21.5' },
] as const

function line(row: ContactListRow) {
  return [t(`contactKind.${row.kind}`).toLowerCase(), row.group].filter(Boolean).join(' · ')
}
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
/** The extra columns leave a card narrower than 40rem (a 1280 window with the panel open). */
const HIDE = '@max-[40rem]:hidden'
const HEAD = 'h-7 px-0 pb-1 text-xs font-medium text-muted-foreground'
const CELL = 'px-0 pt-2.5 pb-2.5 align-top text-sm font-medium tabular-nums'
</script>

<template>
  <Card flush class="overflow-hidden @container" data-tour="contacts-groups" data-contacts-table>
    <PeopleCardHeader :title="t('peopleScreen.contactsTitle')" />
    <div class="pb-3">
      <Table>
        <TableHeader>
          <TableRow class="hover:bg-transparent">
            <TableHead :class="[HEAD, 'pl-4']">{{ t('contactsScreen.column.contact') }}</TableHead>
            <TableHead v-for="column in EXTRA" :key="column.key" :class="[HEAD, column.width, HIDE, 'pl-4 text-right']">
              {{ t(`contactsScreen.column.${column.key}`) }}
            </TableHead>
            <TableHead :class="[HEAD, 'w-29 pr-4 pl-4 text-right']">{{ t('contactsScreen.column.debt') }}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody @keydown="move">
          <!-- A right click (a long press on touch): the contact's actions; «Открыть» picks it for the panel, as the row does. -->
          <EntityMenu
            v-for="row in props.rows"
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
            <TableCell v-for="column in EXTRA" :key="column.key" :class="[CELL, HIDE, 'pl-4 text-right text-muted-foreground']">—</TableCell>
            <TableCell :class="[CELL, 'pr-4 pl-4 text-right']">
              <Money v-if="row.net" :amount="row.net" :currency="props.currency" :decimals="0" colored />
              <span v-else class="text-muted-foreground">—</span>
            </TableCell>
          </TableRow>
          </EntityMenu>
        </TableBody>
      </Table>
    </div>
  </Card>
</template>
