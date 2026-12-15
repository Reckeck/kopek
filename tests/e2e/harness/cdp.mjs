// A minimal Chrome DevTools Protocol driver: headless Chromium, one page,
// evaluate, mouse, viewport and media emulation. No dependencies.
// `launch` starts a browser and drives it (check-layout, check-links); the vitest e2e
// project starts it once in globalSetup (`spawnBrowser`) and every test file `attach`es.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

const CANDIDATES = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable']

/** A page exception as text: an Error's stack, else the fields of a thrown plain object (its description is only «Object»). */
function describeException(failure) {
  const thrown = failure.exception
  const fields = thrown?.preview?.properties?.map((property) => `${property.name}=${property.value}`).join(', ')
  if (thrown?.description && !(thrown.className === 'Object' && fields)) return thrown.description
  return fields ? `thrown {${fields}}` : (thrown?.value ?? failure.text)
}

/** A console call's arguments as one line: strings as they are, objects by their description. */
function describeConsoleArgs(args) {
  return args.map((arg) => arg.value ?? arg.description ?? arg.type).join(' ')
}

/** What a page reports on its own, to be read by the harness: Vue warnings and uncaught exceptions. */
function pageDiagnostic(msg) {
  if (msg.method === 'Runtime.exceptionThrown') return `uncaught: ${describeException(msg.params.exceptionDetails)}`
  if (msg.method !== 'Runtime.consoleAPICalled') return null
  const text = describeConsoleArgs(msg.params.args ?? [])
  return text.startsWith('[Vue warn]') ? text : null
}

/**
 * `code` as an async call whose promise the page holds until it settles. The protocol keeps only a weak reference to it:
 * a garbage collection in the middle of an `await` drops it and the answer is «Promise was collected».
 */
export const held = (code) => `(() => {
  const running = (async () => { ${code} })()
  const all = (globalThis.__pageEvals ??= new Set()).add(running)
  const done = () => all.delete(running)
  running.then(done, done)
  return running
})()`

/** Remembers the last navigations and requests that got no answer: the reason behind a «Failed to fetch … module». */
function networkTrail() {
  const KEPT = 20
  const urls = new Map()
  const lines = []
  const keep = (line) => {
    lines.push(`${new Date().toISOString().slice(11, 23)} ${line}`)
    if (lines.length > KEPT) lines.shift()
  }
  return {
    read: ({ method, params }) => {
      if (method === 'Network.requestWillBeSent') urls.set(params.requestId, params.request.url)
      if (method === 'Network.loadingFinished') urls.delete(params.requestId)
      if (method === 'Page.frameNavigated') keep(`navigated ${params.frame.url}`)
      if (method !== 'Network.loadingFailed') return
      keep(`${params.errorText}${params.canceled ? ' (canceled)' : ''} ${urls.get(params.requestId) ?? ''}`)
      urls.delete(params.requestId)
    },
    lines: () => [...lines],
  }
}

export function findChromium() {
  const wanted = process.env.CHROMIUM
  if (wanted) return wanted
  return CANDIDATES.find((path) => existsSync(path)) ?? null
}

/** Start headless Chromium with remote debugging on `port`; resolves once its page target answers. */
export async function spawnBrowser(binary, port) {
  const profile = mkdtempSync(join(tmpdir(), 'check-layout-'))
  const browser = spawn(
    binary,
    [
      '--headless=new',
      `--remote-debugging-port=${port}`,
      '--no-first-run',
      '--no-sandbox',
      '--disable-gpu',
      '--hide-scrollbars=false',
      // Raster on dedicated tile worker threads instead of a ThreadPool job: with the job (Chromium
      // 131 and 155 alike) the task that marks a pending tree's tiles ready to activate is sometimes
      // never run, the tree never activates, and the renderer main thread waits forever for the next
      // commit (every evaluate, input and screenshot then hangs until the unit times out).
      '--disable-features=UseCompositorJob',
      // The app window is WebKitGTK with a mouse: pointer fine and hover (headless reports none).
      // Touch emulation below switches a phone view to coarse / no hover.
      '--blink-settings=primaryPointerType=4,availablePointerTypes=4,primaryHoverType=2,availableHoverTypes=2',
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  )
  let targets = null
  for (let tries = 0; tries < 100 && !targets; tries++) {
    try {
      targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
    } catch {
      await sleep(150)
    }
  }
  if (!targets) {
    browser.kill()
    throw new Error('chromium did not start')
  }
  const stop = async () => {
    const exited = new Promise((done) => browser.once('exit', done))
    browser.kill()
    await Promise.race([exited, sleep(3000)])
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    } catch {
      // A leftover temp profile is harmless.
    }
  }
  return { stop }
}

// Shorter than the test timeout of the e2e project (60 s): a hung page is then reported with its state, not as a bare timeout.
const EVAL_TIMEOUT_MS = 45_000

/** Connect to the first page of a running browser. `close()` only drops the connection. */
export async function attach(port) {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
  const target = targets.find((item) => item.type === 'page')
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((done, fail) => {
    ws.addEventListener('open', done)
    ws.addEventListener('error', fail)
  })
  let seq = 0
  const pending = new Map()
  let diagnostics = []
  const trail = networkTrail()
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data)
    trail.read(msg)
    const diagnostic = pageDiagnostic(msg)
    if (diagnostic) diagnostics.push(diagnostic)
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg)
      pending.delete(msg.id)
    }
    // «Leave the page?» from an unsaved editor would block the next navigation forever.
    if (msg.method === 'Page.javascriptDialogOpening') {
      ws.send(JSON.stringify({ id: ++seq, method: 'Page.handleJavaScriptDialog', params: { accept: true } }))
    }
  })
  const send = (method, params = {}) =>
    new Promise((done) => {
      const id = ++seq
      pending.set(id, done)
      ws.send(JSON.stringify({ id, method, params }))
    })
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')

  return {
    send,
    sleep,
    /** The Vue warnings and uncaught exceptions the page reported since the last call (or the attach). */
    takeDiagnostics() {
      const taken = diagnostics
      diagnostics = []
      return taken
    },
    /** The last navigations and failed requests, oldest first. */
    networkTrail: trail.lines,
    /** Run `code` (an async function body) in the page and return its JSON value; throws on a page error. */
    async eval(code) {
      let timer
      // A promise that never settles in the page would otherwise hang the run with nothing to read.
      const stuck = new Promise((_done, fail) => {
        timer = setTimeout(async () => {
          // Say what state the page is in: a busy main thread does not answer at all, a hidden or
          // unfocused one answers but draws no frames (requestAnimationFrame never fires).
          const probe = send('Runtime.evaluate', {
            expression: `JSON.stringify({ visibility: document.visibilityState, focus: document.hasFocus(), url: location.href })`,
            returnByValue: true,
          }).then((answer) => answer.result?.result?.value ?? 'no value')
          const state = await Promise.race([probe, sleep(5000).then(() => 'no answer in 5 s: main thread busy')])
          fail(new Error(`page.eval hung for ${EVAL_TIMEOUT_MS} ms (page: ${state}): ${code.trim().slice(0, 200)}`))
        }, EVAL_TIMEOUT_MS)
      })
      const evaluated = send('Runtime.evaluate', {
        expression: held(code),
        awaitPromise: true,
        returnByValue: true,
      })
      const res = await Promise.race([evaluated, stuck]).finally(() => clearTimeout(timer))
      // The protocol's own refusal (the page navigated away, its promise was collected) is not an empty answer.
      if (res.error)
        throw new Error(
          `page.eval got no answer: ${res.error.message}: ${code.trim().slice(0, 200)}\n${trail.lines().join('\n')}`,
        )
      const failure = res.result?.exceptionDetails
      if (failure) throw new Error(describeException(failure))
      return res.result?.result?.value
    },
    /** Navigate; a refused or reset connection (`errorText`: Chromium then shows its own error page) is tried again. */
    async goto(url) {
      let errorText
      for (let attempt = 1; attempt <= 5; attempt++) {
        const { result } = await send('Page.navigate', { url })
        errorText = result?.errorText
        if (!errorText) break
        await sleep(1000 * attempt)
      }
      if (errorText) throw new Error(`could not open ${url}: ${errorText}`)
      await sleep(1500)
    },
    /** Touch emulation cannot be turned back into a fine pointer: run every mouse view first. */
    async viewport(width, height, touch) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: touch })
      await send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 0 })
      await sleep(300)
    },
    async mouse(x, y) {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
    },
    async shot(path) {
      const res = await send('Page.captureScreenshot', { format: 'png' })
      writeFileSync(path, Buffer.from(res.result.data, 'base64'))
    },
    async close() {
      ws.close()
    },
  }
}

export async function launch(binary, port) {
  const browser = await spawnBrowser(binary, port)
  const page = await attach(port)
  const detach = page.close
  page.close = async () => {
    await detach()
    await browser.stop()
  }
  return page
}
