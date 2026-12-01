// check-ui-ignore raw-color: the preview test types a literal colour into a field
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { call } from '@/shared/api/ipc'
import { dracula } from '@/shared/lib/theme/themes/dracula'
import { THEME_TOKENS } from '@/shared/lib/theme/tokens'

import ThemeEditor from './ThemeEditor.vue'

const entry = {
  id: 'theme-1',
  name: 'Dracula',
  mode: 'dark',
  source: 'editor',
  url: null,
  fetchedAt: null,
  contrastWarning: false,
}

function mountEditor(props: Record<string, unknown> = {}) {
  return mount(ThemeEditor, {
    props: { base: dracula, ...props },
    attachTo: document.body,
    global: { plugins: [createPinia(), [VueQueryPlugin, { queryClient: new QueryClient() }]] },
  })
}
type Wrapper = ReturnType<typeof mountEditor>
const field = (wrapper: Wrapper, token: string) => wrapper.get(`[data-theme-editor-field="${token}"]`)
async function type(wrapper: Wrapper, token: string, value: string) {
  await field(wrapper, token).get('[data-theme-editor-text]').setValue(value)
}
async function save(wrapper: Wrapper) {
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}
const saveCalls = () => vi.mocked(call).mock.calls.filter(([command]) => command === 'theme_save')

describe('ThemeEditor', () => {
  beforeEach(() => {
    vi.mocked(call).mockReset()
    vi.mocked(call).mockImplementation(async (command: string) => {
      if (command === 'theme_save') return entry
      if (command === 'theme_list') return []
      if (command === 'update_app_settings') return { theme: 'auto', theme_dark_id: 'theme-1' }
      throw new Error(`unexpected ${command}`)
    })
  })

  it('shows the seven groups and a field for every token, with a colour input and a text field', () => {
    const wrapper = mountEditor()
    expect(
      wrapper.findAll('[data-theme-editor-group]').map((node) => node.attributes('data-theme-editor-group')),
    ).toEqual(['surfaces', 'text', 'status', 'money', 'chart', 'sidebar', 'radius'])
    expect(wrapper.findAll('[data-theme-editor-field]')).toHaveLength(THEME_TOKENS.length)
    expect(field(wrapper, '--card').find('[data-theme-editor-color]').exists()).toBe(true)
    expect((field(wrapper, '--card').get('[data-theme-editor-text]').element as HTMLInputElement).value).toBe(
      dracula.tokens['--card'],
    )
  })

  it('has a radius slider within 0 to 2 rem and no font control', () => {
    const wrapper = mountEditor()
    const slider = field(wrapper, '--radius').get('[data-theme-editor-slider]')
    expect(slider.attributes()).toMatchObject({ min: '0', max: '2' })
    expect(
      wrapper
        .findAll('[data-theme-editor-field]')
        .some((node) => /font/i.test(node.attributes('data-theme-editor-field') ?? '')),
    ).toBe(false)
  })

  it('stacks fields in one column at phone width', () => {
    const grid = mountEditor().get('[data-theme-editor-group="surfaces"] > div')
    expect(grid.classes()).toContain('grid-cols-1')
    expect(grid.classes().filter((name) => /^grid-cols-[2-9]$/.test(name))).toEqual([])
  })

  it('marks an invalid field and reports contrast live', async () => {
    const wrapper = mountEditor()
    expect(wrapper.find('[data-theme-editor-contrast-ok]').exists()).toBe(true)
    await type(wrapper, '--card', 'not-a-colour')
    expect(field(wrapper, '--card').find('[data-theme-editor-invalid]').exists()).toBe(true)
    expect(field(wrapper, '--background').find('[data-theme-editor-invalid]').exists()).toBe(false)
    await type(wrapper, '--card', dracula.tokens['--card'])
    await type(wrapper, '--muted-foreground', dracula.tokens['--background'])
    expect(wrapper.find('[data-theme-editor-pair]').text()).toContain('--muted-foreground')
  })

  it('moves the radius text with the slider', async () => {
    const wrapper = mountEditor()
    await field(wrapper, '--radius').get('[data-theme-editor-slider]').setValue('1.5')
    expect((field(wrapper, '--radius').get('[data-theme-editor-text]').element as HTMLInputElement).value).toBe(
      '1.5rem',
    )
  })

  it('saves a clean draft in one click and reports it', async () => {
    const wrapper = mountEditor()
    await save(wrapper)
    expect(saveCalls()).toHaveLength(1)
    expect(wrapper.emitted('saved')).toHaveLength(1)
  })

  it('does not save errors and shows the fix message', async () => {
    const wrapper = mountEditor()
    await type(wrapper, '--card', 'nope')
    await save(wrapper)
    expect(saveCalls()).toHaveLength(0)
    expect(wrapper.find('[data-theme-editor-errors]').exists()).toBe(true)
  })

  it('asks «Use anyway» for a contrast warning, then saves it flagged', async () => {
    const wrapper = mountEditor()
    await type(wrapper, '--muted-foreground', dracula.tokens['--background'])
    await save(wrapper)
    expect(saveCalls()).toHaveLength(0)
    expect(wrapper.find('[data-theme-editor-confirm]').exists()).toBe(true)
    await save(wrapper)
    expect(saveCalls()).toHaveLength(1)
    expect((saveCalls()[0][1] as { input: { contrastWarning: boolean } }).input.contrastWarning).toBe(true)
  })

  it('asks to make a local copy of a URL theme and drops the link', async () => {
    const wrapper = mountEditor({ entry: { ...entry, source: 'url', url: 'https://example.test/t.css' } })
    await save(wrapper)
    expect(saveCalls()).toHaveLength(0)
    expect(wrapper.find('[data-theme-editor-local]').exists()).toBe(true)
    await save(wrapper)
    const { input } = saveCalls()[0][1] as { input: Record<string, unknown> }
    expect(input).toMatchObject({ source: 'editor', url: null, fetchedAt: null })
  })

  it('previews the draft on its own element only, never on the document or the active theme', async () => {
    const wrapper = mountEditor()
    const rootBefore = document.documentElement.getAttribute('style')
    await type(wrapper, '--card', '#123456')
    const preview = wrapper.get('[data-theme-preview]').element as HTMLElement
    expect(preview.style.getPropertyValue('--card')).toBe('#123456')
    expect(document.documentElement.getAttribute('style')).toBe(rootBefore)
    expect(document.documentElement.style.getPropertyValue('--card')).toBe('')
    wrapper.unmount()
    expect(document.documentElement.style.getPropertyValue('--card')).toBe('')
  })

  it('keeps the last valid preview while a field is invalid', async () => {
    const wrapper = mountEditor()
    await type(wrapper, '--card', 'nope')
    const preview = wrapper.get('[data-theme-preview]').element as HTMLElement
    expect(preview.style.getPropertyValue('--card')).toBe(dracula.tokens['--card'])
  })

  it('Apply saves the draft and selects it in the slot of its mode', async () => {
    const wrapper = mountEditor()
    await wrapper.get('[data-theme-editor-apply]').trigger('click')
    await flushPromises()
    expect(saveCalls()).toHaveLength(1)
    const update = vi.mocked(call).mock.calls.find(([command]) => command === 'update_app_settings')
    expect(update?.[1]).toMatchObject({ input: { theme_dark_id: 'theme-1' } })
    expect(wrapper.emitted('saved')).toHaveLength(1)
  })

  it('exports through theme_export_file and never saves', async () => {
    vi.mocked(call).mockImplementation(async (command: string) => {
      if (command === 'theme_export_file') return '/home/u/Dracula.css'
      throw new Error(`unexpected ${command}`)
    })
    const wrapper = mountEditor()
    await wrapper.get('[data-theme-editor-export]').trigger('click')
    await flushPromises()
    expect(call).toHaveBeenCalledWith('theme_export_file', expect.objectContaining({ fileName: 'Dracula' }))
    expect(saveCalls()).toHaveLength(0)
  })

  it('does not export a draft with errors', async () => {
    const wrapper = mountEditor()
    await type(wrapper, '--background', 'nope')
    await wrapper.get('[data-theme-editor-export]').trigger('click')
    await flushPromises()
    expect(call).not.toHaveBeenCalledWith('theme_export_file', expect.anything())
  })
})
