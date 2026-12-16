import { flushPromises, mount } from '@vue/test-utils'
import { VueQueryPlugin } from '@tanstack/vue-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { call } from '@/shared/api/ipc'

import type { CameraPort } from '../../model/camera-port'
import ScanQr from './ScanQr.vue'

let camera: CameraPort
vi.mock('../../model/camera-port', () => ({ useCameraPort: () => camera }))

const TARGET: PairTarget = { token: 'tok', name: 'Сочный Апельсин', short_key: 'ab12 cd34', purpose: 'sync' }

function cameraPort(overrides: Partial<CameraPort> = {}): CameraPort {
  return {
    available: true,
    requestPermission: async () => 'granted',
    scan: () => new Promise(() => undefined),
    openSettings: async () => undefined,
    ...overrides,
  }
}

function card(wrapper: ReturnType<typeof mount>, title: string) {
  const node = wrapper.findAll('[role="radio"]').find((entry) => entry.text().includes(title))
  if (!node) throw new Error(`no card "${title}"`)
  return node
}
const button = (wrapper: ReturnType<typeof mount>, label: string) =>
  wrapper.findAll('button').find((node) => node.text() === label)
async function press(wrapper: ReturnType<typeof mount>, label: string) {
  const node = button(wrapper, label)
  if (!node) throw new Error(`no button "${label}"`)
  await node.trigger('click')
}

/** The camera layer is drawn over the page, outside the block. */
const layer = () => document.querySelector('[data-camera-layer]')

function join(purpose: PairQrPurpose = 'sync') {
  return mount(ScanQr, { props: { purpose }, attachTo: document.body, global: { plugins: [VueQueryPlugin] } })
}

describe('ScanQr: the two cards', () => {
  beforeEach(() => {
    camera = cameraPort()
    vi.mocked(call).mockReset()
  })

  it('shows one block with the QR card and the Code card, each with a title and a text', () => {
    const wrapper = join()
    expect(wrapper.findAll('[role="radio"]')).toHaveLength(2)
    expect(card(wrapper, 'QR').text()).toContain('Наведите камеру')
    expect(card(wrapper, 'Код').text()).toContain('6 цифр')
    wrapper.unmount()
  })

  it('without a camera (desktop) the QR card is disabled with the reason and the Code card still works', async () => {
    camera = cameraPort({ available: false })
    const wrapper = join()
    expect(card(wrapper, 'QR').attributes('disabled')).toBeDefined()
    expect(card(wrapper, 'QR').text()).toContain('нет камеры')
    await card(wrapper, 'Код').trigger('click')
    expect(wrapper.find('#pair-qr-code').exists()).toBe(true)
    wrapper.unmount()
  })
})

describe('ScanQr: scanning', () => {
  beforeEach(() => {
    vi.mocked(call).mockReset()
  })

  it('QR asks for the camera first; Allow opens the viewfinder; a scanned pairing code connects at once, no confirmation and no tap', async () => {
    camera = cameraPort({ scan: async () => 'kopek-pair:1:s:x' })
    vi.mocked(call).mockResolvedValue(TARGET)
    const wrapper = join()
    await card(wrapper, 'QR').trigger('click')
    expect(wrapper.text()).toContain('Камера нужна только чтобы прочитать QR')
    await press(wrapper, 'Разрешить камеру')
    await flushPromises()
    expect(vi.mocked(call)).toHaveBeenCalledWith('pair_qr_scan', { text: 'kopek-pair:1:s:x', purpose: 'sync' })
    expect(vi.mocked(call)).toHaveBeenCalledWith('pair_qr_connect', { input: { token: 'tok', password: null } })
    expect(wrapper.text()).not.toContain('Сопрячься с «Сочный Апельсин»?')
    expect(wrapper.emitted('connected')).toHaveLength(1)
    wrapper.unmount()
  })

  it('a scanned vault-transfer code still asks for confirmation with name and key', async () => {
    camera = cameraPort({ scan: async () => 'kopek-pair:1:t:x' })
    vi.mocked(call).mockResolvedValue({ ...TARGET, purpose: 'transfer' })
    const wrapper = join('transfer')
    await card(wrapper, 'QR').trigger('click')
    await press(wrapper, 'Разрешить камеру')
    await flushPromises()
    expect(vi.mocked(call)).not.toHaveBeenCalledWith('pair_qr_connect', expect.anything())
    expect(wrapper.text()).toContain('ab12 cd34')
    wrapper.unmount()
  })

  it('a vault transfer can be confirmed with a fingerprint instead of the typed password', async () => {
    camera = cameraPort({ scan: async () => 'kopek-pair:1:t:x' })
    vi.mocked(call).mockImplementation(async (name: string) => {
      if (name === 'security_state') return { biometric: 'enabled' } as never
      if (name === 'biometric_confirm') return { token: 'tok-bio', expires_in_secs: 60 } as never
      if (name === 'pair_qr_scan') return { ...TARGET, purpose: 'transfer' } as never
      return null as never
    })
    const wrapper = join('transfer')
    await card(wrapper, 'QR').trigger('click')
    await press(wrapper, 'Разрешить камеру')
    await flushPromises()
    await press(wrapper, 'Подтвердить отпечатком')
    await flushPromises()
    expect(vi.mocked(call)).toHaveBeenCalledWith('pair_qr_connect', {
      input: { token: 'tok', password: null, confirmation: 'tok-bio' },
    })
    wrapper.unmount()
  })

  it('a refused permission shows the denied text; a permanent one has no Ask-again button; typing is offered in both', async () => {
    camera = cameraPort({ requestPermission: async () => 'denied' })
    let wrapper = join()
    await card(wrapper, 'QR').trigger('click')
    await press(wrapper, 'Разрешить камеру')
    await flushPromises()
    expect(wrapper.text()).toContain('Доступ к камере выключен')
    expect(button(wrapper, 'Спросить ещё раз')).toBeDefined()
    expect(button(wrapper, 'Ввести код вместо этого')).toBeDefined()
    wrapper.unmount()

    const openSettings = vi.fn(async () => undefined)
    camera = cameraPort({ requestPermission: async () => 'permanent', openSettings })
    wrapper = join()
    await card(wrapper, 'QR').trigger('click')
    await press(wrapper, 'Разрешить камеру')
    await flushPromises()
    expect(wrapper.text()).toContain('закрыт в настройках системы')
    expect(button(wrapper, 'Спросить ещё раз')).toBeUndefined()
    expect(button(wrapper, 'Ввести код вместо этого')).toBeDefined()
    await press(wrapper, 'Открыть настройки')
    expect(openSettings).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('a code the backend refuses is rejected with its text, and Scan again reopens the camera', async () => {
    let scans = 0
    camera = cameraPort({
      scan: () => (scans++ === 0 ? Promise.resolve('https://example.com') : new Promise(() => undefined)),
    })
    vi.mocked(call).mockRejectedValue({ code: 'SYNC_QR_INVALID', message: 'x' })
    const wrapper = join()
    await card(wrapper, 'QR').trigger('click')
    await press(wrapper, 'Разрешить камеру')
    await flushPromises()
    expect(wrapper.text()).toContain('Это не код Kopek')
    await press(wrapper, 'Сканировать ещё раз')
    expect(layer()?.textContent).toContain('Наведите камеру на QR на другом')
    wrapper.unmount()
  })

  it('the camera layer: the page is see-through while it is open; typing the code and Cancel are on it', async () => {
    let aborted = false
    camera = cameraPort({
      scan: (signal) =>
        new Promise(() => {
          signal.onabort = () => (aborted = true)
        }),
    })
    const wrapper = join()
    await card(wrapper, 'QR').trigger('click')
    await press(wrapper, 'Разрешить камеру')
    await flushPromises()
    expect(document.documentElement.hasAttribute('data-camera')).toBe(true)
    layer()?.querySelector<HTMLElement>('[data-camera-code]')?.click()
    await flushPromises()
    expect(aborted).toBe(true)
    expect(document.documentElement.hasAttribute('data-camera')).toBe(false)
    expect(layer()).toBeNull()
    expect(wrapper.find('#pair-qr-code').exists()).toBe(true)
    wrapper.unmount()
  })

  it('Cancel on the camera without the code card returns to the camera question, not to an empty block', async () => {
    camera = cameraPort()
    const wrapper = mount(ScanQr, { props: { purpose: 'transfer', codeCard: false }, attachTo: document.body })
    await flushPromises()
    await press(wrapper, 'Разрешить камеру')
    await flushPromises()
    expect(layer()?.querySelector('[data-camera-code]')).toBeNull()
    layer()?.querySelector<HTMLElement>('[data-camera-cancel]')?.click()
    await flushPromises()
    expect(layer()).toBeNull()
    expect(button(wrapper, 'Разрешить камеру')).toBeDefined()
    wrapper.unmount()
  })
})

describe('ScanQr: the typed code', () => {
  beforeEach(() => {
    camera = cameraPort()
    vi.mocked(call).mockReset()
  })

  async function openCode() {
    const wrapper = join()
    await card(wrapper, 'Код').trigger('click')
    return wrapper
  }

  it('a short code is not sent: the message sits under the field', async () => {
    const wrapper = await openCode()
    await wrapper.find('#pair-qr-code').setValue('12')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('Введите 6 цифр')
    expect(vi.mocked(call)).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('six digits go to the backend; a wrong code is rejected and Try again returns to the field', async () => {
    vi.mocked(call).mockRejectedValue({ code: 'SYNC_BAD_CODE', message: 'x' })
    const wrapper = await openCode()
    await wrapper.find('#pair-qr-code').setValue('111111')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(vi.mocked(call)).toHaveBeenCalledWith('pair_code_connect', { purpose: 'sync', code: '111111' })
    expect(wrapper.text()).toContain('Код не подошёл')
    await press(wrapper, 'Попробовать ещё раз')
    expect(wrapper.find('#pair-qr-code').exists()).toBe(true)
    wrapper.unmount()
  })

  it('the right code connects and tells the parent', async () => {
    vi.mocked(call).mockResolvedValue(null)
    const wrapper = await openCode()
    await wrapper.find('#pair-qr-code').setValue('482913')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.emitted('connected')).toHaveLength(1)
    wrapper.unmount()
  })
})

describe('ScanQr: codeCard false', () => {
  beforeEach(() => {
    camera = cameraPort()
    vi.mocked(call).mockReset()
  })

  it('has no choice cards and no way to the typed code, and goes straight to the camera question', async () => {
    const wrapper = mount(ScanQr, { props: { purpose: 'transfer', codeCard: false }, attachTo: document.body })
    await flushPromises()
    expect(wrapper.findAll('[role="radio"]')).toHaveLength(0)
    expect(wrapper.find('#pair-qr-code').exists()).toBe(false)
    expect(button(wrapper, 'Разрешить камеру')).toBeDefined()
    expect(button(wrapper, 'Ввести код вместо этого')).toBeUndefined()
  })

  it('a refused permission does not offer typing the code', async () => {
    camera = cameraPort({ requestPermission: async () => 'denied' })
    const wrapper = mount(ScanQr, { props: { purpose: 'transfer', codeCard: false }, attachTo: document.body })
    await flushPromises()
    await press(wrapper, 'Разрешить камеру')
    await flushPromises()
    expect(wrapper.text()).toContain('Разрешите его, чтобы сканировать, или отмените.')
    expect(wrapper.text()).not.toContain('введите код')
    wrapper.unmount()
  })
})
