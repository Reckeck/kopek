import { call } from '@/shared/api/ipc'
import { copyText } from '@/shared/lib/clipboard'
import { activeLocale } from '@/shared/lib/locale'

/**
 * «Поделиться» (boards 852491, 1012525): the event as a chat text — purchases, shares, who pays whom
 * (`get_shared_event_share_text`) — through the system «Поделиться», or copied where there is none.
 */
export async function shareEvent(eventId: string) {
  const text = await call<string>('get_shared_event_share_text', {
    input: { event_id: eventId, locale: activeLocale.value },
  })
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    await copyText(text)
    return
  }
  try {
    await navigator.share({ text })
  } catch {
    // The user closed the system sheet: nothing to say.
  }
}
