import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { call, onEvent } from '@/shared/api/ipc'

import ShowQr from './ShowQr.vue'

const view = (expiresInMs: number): PairQrView => ({
  payload_svg: '<svg xmlns="http://www.w3.org/2000/svg"/>',
  name: 'Тихий Банан',
  short_key: 'ab12 cd34',
  expires_at_ms: Date.now() + expiresInMs,
  code: '482913',
})

async function show(opened: PairQrView | Error) {
  vi.mocked(call).mockReset()
  vi.mocked(call).mockImplementation(async (cmd: string) => {
    if (cmd === 'pair_qr_start') {
      if (opened instanceof Error) throw { code: 'SYNC_QR_UNREACHABLE', message: 'x' }
      return opened
    }
    return null
  })
  const wrapper = mount(ShowQr, { props: { purpose: 'sync' } })
  await flushPromises()
  return wrapper
}

describe('ShowQr', () => {
  beforeEach(() => vi.useRealTimers())

  it('shows the QR as an image, the typed code big and grouped, the time left and Cancel; no copy button', async () => {
    const wrapper = await show(view(300_000))
    expect(wrapper.find('img').attributes('src')).toMatch(/^data:image\/svg\+xml/)
    expect(wrapper.text()).toContain('482 913')
    expect(wrapper.text()).toMatch(/Осталось \d:\d\d/)
    const labels = wrapper.findAll('button').map((node) => node.text())
    expect(labels).toEqual(['Отмена'])
    expect(vi.mocked(call)).toHaveBeenCalledWith('pair_qr_start', { purpose: 'sync' })
  })

  it('peer connected hides the QR and the code, keeps Cancel', async () => {
    const wrapper = await show(view(300_000))
    const handler = vi.mocked(onEvent).mock.calls.at(-1)?.[1] as (event: PairQrStateEvent) => void
    handler({ purpose: 'sync', state: 'peer-connected', error_code: null })
    await flushPromises()
    expect(wrapper.find('img').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('482 913')
    expect(wrapper.text()).toContain('подключается')
    expect(wrapper.findAll('button').map((node) => node.text())).toEqual(['Отмена'])
  })

  it('a refused start is the failed state with the error text and «Show a new QR» that opens again', async () => {
    const wrapper = await show(new Error('x'))
    expect(wrapper.text()).toContain('Не удалось найти устройство')
    const again = wrapper.findAll('button').find((node) => node.text() === 'Показать новый QR')
    if (!again) throw new Error('no "Показать новый QR" button')
    vi.mocked(call).mockImplementation(async () => view(300_000))
    await again.trigger('click')
    await flushPromises()
    expect(wrapper.find('img').exists()).toBe(true)
  })

  it('expires when the deadline passes', async () => {
    vi.useFakeTimers()
    const wrapper = await show(view(2_000))
    vi.advanceTimersByTime(3_000)
    await flushPromises()
    expect(wrapper.text()).toContain('Код истёк')
    expect(wrapper.find('img').exists()).toBe(false)
  })

  it('turns the secure window on while it is shown and off when it goes away', async () => {
    const wrapper = await show(view(300_000))
    expect(vi.mocked(call)).toHaveBeenCalledWith('secure_screen', { on: true })
    wrapper.unmount()
    expect(vi.mocked(call)).toHaveBeenCalledWith('secure_screen', { on: false })
  })

  it('Cancel closes the window in the backend and tells the parent', async () => {
    const wrapper = await show(view(300_000))
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(vi.mocked(call)).toHaveBeenCalledWith('pair_qr_cancel', { purpose: 'sync' })
    expect(wrapper.emitted('cancel')).toHaveLength(1)
  })

  describe('backend pair-qr-state', () => {
    async function emitting() {
      const wrapper = await show(view(300_000))
      const handler = vi.mocked(onEvent).mock.calls.at(-1)?.[1] as (event: PairQrStateEvent) => void
      const send = async (state: PairQrState, error_code: string | null = null) => {
        handler({ purpose: 'sync', state, error_code })
        await flushPromises()
      }
      return { wrapper, send }
    }

    it('a refused try keeps the QR and the code and says the tries left; the third closes it', async () => {
      const { wrapper, send } = await emitting()
      await send('failed', 'SYNC_BAD_CODE')
      expect(wrapper.find('img').exists()).toBe(true)
      expect(wrapper.text()).toContain('482 913')
      expect(wrapper.find('[data-pair-wrong]').text()).toContain('2')
      await send('failed', 'SYNC_BAD_CODE')
      await send('failed', 'SYNC_BAD_CODE')
      expect(wrapper.find('img').exists()).toBe(false)
      expect(wrapper.find('[role="alert"]').exists()).toBe(true)
    })

    it('an expired window is final at once', async () => {
      const { wrapper, send } = await emitting()
      await send('failed', 'SYNC_QR_EXPIRED')
      expect(wrapper.text()).toContain('Код истёк')
    })

    it('peer-connected shows connecting; done tells the parent', async () => {
      const { wrapper, send } = await emitting()
      await send('peer-connected')
      expect(wrapper.text()).toContain('подключается')
      await send('done')
      expect(wrapper.emitted('done')).toHaveLength(1)
    })
  })
})
