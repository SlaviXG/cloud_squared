// Claude planner chat panel. Claude proposes ExperimentSpecs; the local solver
// computes them only after the user presses Run; Claude then interprets the
// computed summary. Model text is always inserted as text, never as HTML.
import {makeDraggable} from './panel-drag.js'

const DATASET_LABELS = {
  'era5-easter-2024-global': 'ERA5 Easter 2024 · global',
  'era5-easter-2024-regional': 'ERA5 Easter 2024',
  'synthetic-playback': 'Synthetic playback',
  'arco-smoke': 'ERA5 smoke hour'
}

/** Pure: compact card fields for one ExperimentSpec. */
export function specCard(spec) {
  const forward = spec.direction === 'forward'
  const synthetic = /synthetic/.test(spec.dataset_id)
  return {
    id: spec.experiment_id,
    level: `${spec.pressure_hpa} hPa`,
    direction: forward ? 'Forward' : 'Backward',
    dataset: DATASET_LABELS[spec.dataset_id] || spec.dataset_id,
    badge: synthetic ? 'SYNTHETIC' : 'ERA5',
    anchorLabel: forward ? 'Release' : 'Arrival',
    anchor: formatUtc(forward ? spec.release_time_utc : spec.arrival_time_utc),
    hours: `${spec.duration_hours} h`,
    step: `${spec.step_minutes} min`,
    parcels: `${spec.initial_particles?.length ?? 0} parcels`
  }
}

/** Pure: "2024-03-27T15:00:00Z" -> "27 Mar 2024 15:00 UTC". */
export function formatUtc(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
  const pad = n => String(n).padStart(2, '0')
  return `${date.getUTCDate()} ${months[date.getUTCMonth()]} ${date.getUTCFullYear()} ` +
    `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`
}

/** Pure: the assistant turn stored in history, so later turns know what was proposed. */
export function assistantTurn(reply, specs = []) {
  if (!specs.length) return reply
  const list = specs.map(spec => {
    const card = specCard(spec)
    return `${card.id}: ${card.level} ${card.direction.toLowerCase()} ${spec.dataset_id} ` +
      `${card.anchorLabel.toLowerCase()} ${spec.release_time_utc || spec.arrival_time_utc}, ` +
      `${card.hours}, ${card.step}, ${card.parcels}`
  }).join('; ')
  return `${reply}\n[Proposed: ${list}]`
}

/** Pure: a readable message for an error reply. */
export function errorText(message) {
  if (/ANTHROPIC_API_KEY/.test(message || '')) return message + ' The rest of the globe works without it.'
  return message || 'The planner failed.'
}

async function postPlan(payload, fetchImpl = fetch) {
  let response
  try {
    response = await fetchImpl('/api/plan', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload)
    })
  } catch {
    throw new Error('Network error: the planner needs the local dev server (npm --prefix frontend run dev).')
  }
  let data
  try {
    data = await response.json()
  } catch {
    throw new Error(`The planner route returned HTTP ${response.status} without JSON.`)
  }
  if (data?.error) throw new Error(errorText(data.error))
  if (!response.ok) throw new Error(`The planner route returned HTTP ${response.status}.`)
  return data
}

function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text != null) node.textContent = text
  return node
}

const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5h16v10H9l-5 4z"/></svg>'
const GAP = 14

/**
 * Pure: the free vertical band between the page header and the playback footer,
 * as [top, bottom] offsets in px. Falls back to fixed insets when either is missing.
 */
export function freeBand(headerBottom, footerTop, viewportHeight, gap = GAP) {
  const top = Number.isFinite(headerBottom) ? headerBottom + gap : 200
  const bottom = Number.isFinite(footerTop) ? Math.max(gap, viewportHeight - footerTop + gap) : 120
  return [Math.round(top), Math.round(bottom)]
}

/**
 * Mount the chat. `submit(specs)` must run the batch locally and resolve
 * ExperimentResult[]; `onResults(results, specs)` is optional.
 */
export function mountChat({submit, onResults, fetchImpl} = {}) {
  if (typeof location !== 'undefined' && location.protocol === 'file:') return null
  const doFetch = fetchImpl || ((...args) => fetch(...args))
  const messages = []
  let pending = false

  const toggle = el('button', 'cloud2-chat-toggle')
  toggle.type = 'button'
  toggle.innerHTML = ICON + '<span>Ask Claude</span>'
  toggle.setAttribute('aria-expanded', 'false')
  toggle.setAttribute('aria-controls', 'cloud2-chat')

  const panel = el('section', 'cloud2-chat')
  panel.id = 'cloud2-chat'
  panel.hidden = true
  panel.setAttribute('aria-label', 'Experiment planner chat')

  const head = el('div', 'cloud2-chat-head')
  head.tabIndex = 0
  head.setAttribute('role', 'group')
  head.setAttribute('aria-label', 'Move planner with arrow keys')
  head.title = 'Drag to move · Double-click to reset position'
  const title = el('strong', null, 'Experiment planner')
  const note = el('small', null, 'Claude proposes specs · the local solver computes')
  const close = el('button', 'cloud2-chat-close', '×')
  close.type = 'button'
  close.setAttribute('aria-label', 'Close planner')
  head.append(el('div', null), close)
  head.firstChild.append(title, note)

  const log = el('div', 'cloud2-chat-log')
  log.setAttribute('role', 'log')
  log.setAttribute('aria-live', 'polite')
  log.append(el('p', 'cloud2-chat-hint',
    'Ask a question with any numbers you need, e.g. “Could dust from western Algeria reach ' +
    'Germany around 30 March 2024? 200 parcels, 72 h, both levels, 30-minute steps.”'))

  const form = el('form', 'cloud2-chat-form')
  const input = el('textarea')
  input.rows = 2
  input.placeholder = 'Ask a research question…'
  input.setAttribute('aria-label', 'Message to the planner')
  const send = el('button', 'cloud2-chat-send', 'Send')
  send.type = 'submit'
  form.append(input, send)
  panel.append(head, log, form)
  document.body.append(panel, toggle)

  // Keep the toggle and the panel in the free band between header and footer.
  function layout() {
    const header = document.querySelector('header')?.getBoundingClientRect()
    const footer = document.querySelector('footer')?.getBoundingClientRect()
    const [top, bottom] = freeBand(header?.bottom, footer?.top, window.innerHeight)
    for (const node of [panel, toggle]) {
      node.style.setProperty('--chat-top', top + 'px')
      node.style.setProperty('--chat-bottom', bottom + 'px')
    }
  }
  layout()
  window.addEventListener('resize', layout)
  if (window.ResizeObserver) {
    const observer = new window.ResizeObserver(layout)
    for (const node of document.querySelectorAll('header, footer')) observer.observe(node)
  }
  const fit = makeDraggable(panel, head)

  function setOpen(open) {
    panel.hidden = !open
    toggle.hidden = open
    toggle.setAttribute('aria-expanded', String(open))
    if (open) {
      layout()
      fit()
      input.focus({preventScroll: true})
    } else toggle.focus()
  }
  toggle.addEventListener('click', () => setOpen(panel.hidden))
  close.addEventListener('click', () => setOpen(false))
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') setOpen(false)
  })
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      form.requestSubmit()
    }
  })

  function add(node) {
    log.append(node)
    log.scrollTop = log.scrollHeight
    return node
  }
  const bubble = (role, text) => add(el('div', `cloud2-msg cloud2-${role}`, text))
  const error = text => {
    const node = bubble('error', text)
    node.setAttribute('role', 'alert')
    return node
  }
  function busy(text) {
    const node = bubble('status', text)
    return () => node.remove()
  }
  function setPending(value) {
    pending = value
    send.disabled = value
    input.disabled = value
  }

  function renderCards(specs, receptor, question) {
    const wrap = el('div', 'cloud2-cards')
    for (const spec of specs) {
      const card = specCard(spec)
      const box = el('div', 'cloud2-card')
      const top = el('div', 'cloud2-card-top')
      top.append(el('span', 'cloud2-card-level', `${card.level} · ${card.direction}`),
        el('span', `cloud2-badge ${card.badge === 'SYNTHETIC' ? 'synthetic' : 'era5'}`, card.badge))
      const dl = el('dl')
      for (const [k, v] of [['Dataset', card.dataset], [card.anchorLabel, card.anchor],
        ['Run', `${card.hours} · ${card.step}`], ['Parcels', card.parcels]]) {
        dl.append(el('dt', null, k), el('dd', null, v))
      }
      box.append(top, dl, el('code', 'cloud2-card-id', card.id))
      wrap.append(box)
    }
    if (receptor) {
      wrap.append(el('p', 'cloud2-receptor',
        `Receptor: ${receptor.name ? receptor.name + ' ' : ''}${receptor.west}–${receptor.east}°E, ` +
        `${receptor.south}–${receptor.north}°N`))
    }
    const run = el('button', 'cloud2-run', 'Run')
    run.type = 'button'
    if (typeof submit !== 'function') {
      run.disabled = true
      run.title = 'Running is not wired up on this page.'
    }
    run.addEventListener('click', async () => {
      if (pending) return
      run.disabled = true
      setPending(true)
      let done = busy('Running locally…')
      try {
        const results = await submit(specs)
        done()
        if (!Array.isArray(results) || !results.length) throw new Error('The local run returned no results.')
        run.textContent = 'Computed'
        try { onResults?.(results, specs) } catch (e) { console.error(e) }
        done = busy('Interpreting computed results…')
        const answer = await postPlan({mode: 'explain', question, results, receptor_box: receptor || null}, doFetch)
        done()
        const node = add(el('div', 'cloud2-msg cloud2-explain'))
        node.append(el('span', 'cloud2-explain-label', 'Interpretation of computed results'),
          el('p', null, answer.reply))
        messages.push({role: 'user', content: 'I ran the proposed batch.'},
          {role: 'assistant', content: answer.reply})
      } catch (e) {
        done()
        error(e.message || String(e))
        run.disabled = false
        run.textContent = 'Retry run'
      } finally {
        setPending(false)
      }
    })
    wrap.append(run)
    add(wrap)
  }

  form.addEventListener('submit', async event => {
    event.preventDefault()
    const text = input.value.trim()
    if (!text || pending) return
    input.value = ''
    bubble('user', text)
    messages.push({role: 'user', content: text})
    setPending(true)
    const done = busy('Claude is planning…')
    try {
      const result = await postPlan({mode: 'plan', messages}, doFetch)
      done()
      const specs = Array.isArray(result.specs) ? result.specs : []
      bubble('assistant', result.reply || '')
      messages.push({role: 'assistant', content: assistantTurn(result.reply || '(no reply)', specs)})
      if (specs.length) renderCards(specs, result.receptor_box, text)
    } catch (e) {
      done()
      messages.pop() // Keep history alternating; the user can resend.
      error(e.message || String(e))
    } finally {
      setPending(false)
      input.focus()
    }
  })

  // ?chat opens the planner on load, for demos and screenshots.
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('chat')) setOpen(true)

  return {open: () => setOpen(true), close: () => setOpen(false), panel, toggle}
}
