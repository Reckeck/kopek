import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'

import { call } from '@/shared/api/ipc'

/** The notification journal (newest first) and how many records of it are unread: the list and the profile menu share it. */
export function useUnreadNotices() {
  const notices = useQuery({ queryKey: ['notifications'], queryFn: () => call<NoticeRecord[]>('list_notifications') })
  const unread = computed(() => (notices.data.value ?? []).filter((record) => !record.read).length)
  return { notices, unread }
}
