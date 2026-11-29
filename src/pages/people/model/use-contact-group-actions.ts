import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { FolderInput, FolderMinus, Pencil } from 'lucide-vue-next'

import { useContactGroupEdit } from '@/features/contact-edit'
import { useContacts } from '@/shared/api/queries'
import type { UiAction } from '@/shared/ui/context-menu'

import type { ContactSection } from '../lib/contact-sections'

/**
 * The group header's actions on «Контакты» (Q31): «Переименовать» and «Перенести всех» open the group dialog,
 * «Разгруппировать» moves everyone to «Без группы» at once (with «Отменить»). They act on every contact of the group,
 * the ones a chip or the search hides too.
 */
export function useContactGroupActions() {
  const { t } = useI18n()
  const contacts = useContacts()
  const ungroup = useContactGroupEdit()
  const dialog = ref<{ open: boolean; mode: 'rename' | 'move'; group: string; contacts: Contact[] }>({
    open: false,
    mode: 'rename',
    group: '',
    contacts: [],
  })
  const membersOf = (group: string) => (contacts.data.value ?? []).filter((contact) => contact.group.trim() === group)

  function actionsOf(section: ContactSection): UiAction[] {
    const named = Boolean(section.group)
    const open = (mode: 'rename' | 'move') => () => {
      dialog.value = { open: true, mode, group: section.group, contacts: membersOf(section.group) }
    }
    return [
      { id: 'rename', label: t('contactsGroups.rename.action'), icon: Pencil, hidden: !named, run: open('rename') },
      { id: 'move', label: t('contactsGroups.move.action'), icon: FolderInput, run: open('move') },
      {
        id: 'ungroup',
        label: t('contactsGroups.ungroup'),
        icon: FolderMinus,
        hidden: !named,
        separated: true,
        run: () =>
          ungroup.mutate({ contacts: membersOf(section.group), from: section.group, to: '', action: 'ungroup' }),
      },
    ]
  }

  return { dialog, actionsOf }
}
