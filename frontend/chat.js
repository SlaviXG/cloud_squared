// Cloud² agent chat panel (Claude under the hood). Claude proposes ExperimentSpecs; the local solver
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

/**
 * Pure: parse a safe Markdown subset into a small tree. Blocks are
 * {type:'p'|'h', inlines}, {type:'ul'|'ol', items:[inlines]}; inlines are
 * {type:'text'|'strong'|'em'|'code', text} or {type:'br'}. Raw HTML stays text.
 */
export function parseMarkdown(source) {
  const blocks = []
  let para = null
  let list = null
  const flush = () => { para = null; list = null }
  for (const raw of String(source ?? '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd()
    if (!line.trim()) { flush(); continue }
    const heading = /^\s{0,3}#{1,6}\s+(.*?)\s*#*$/.exec(line)
    const bullet = /^\s*[-*+]\s+(.*)$/.exec(line)
    const numbered = /^\s*\d{1,3}[.)]\s+(.*)$/.exec(line)
    if (heading) {
      flush()
      blocks.push({type: 'h', inlines: parseInline(heading[1])})
    } else if (bullet || numbered) {
      const type = bullet ? 'ul' : 'ol'
      if (!list || list.type !== type) {
        para = null
        list = {type, items: []}
        blocks.push(list)
      }
      list.items.push(parseInline((bullet || numbered)[1]))
    } else if (list && /^\s{2,}\S/.test(raw)) {
      // Indented continuation of the last list item.
      list.items[list.items.length - 1].push({type: 'text', text: ' '}, ...parseInline(line.trim()))
    } else if (para) {
      para.inlines.push({type: 'br'}, ...parseInline(line))
    } else {
      list = null
      para = {type: 'p', inlines: parseInline(line)}
      blocks.push(para)
    }
  }
  return blocks
}

/** Pure: inline spans for **bold**, *italic* / _italic_ and `code`. */
export function parseInline(text) {
  const out = []
  const pattern = /`([^`]+)`|\*\*(.+?)\*\*|__(.+?)__|\*(?!\s)([^*]+?)\*|(?<![\w])_(?!\s)([^_]+?)_(?![\w])/g
  let last = 0
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) out.push({type: 'text', text: text.slice(last, match.index)})
    if (match[1] != null) out.push({type: 'code', text: match[1]})
    else if (match[2] != null || match[3] != null) out.push({type: 'strong', text: match[2] ?? match[3]})
    else out.push({type: 'em', text: match[4] ?? match[5]})
    last = match.index + match[0].length
  }
  if (last < text.length) out.push({type: 'text', text: text.slice(last)})
  return out
}

/** Build DOM nodes for a parsed Markdown tree, using textContent only. */
export function renderMarkdown(source, doc = document) {
  const make = (tag, text) => {
    const node = doc.createElement(tag)
    if (text != null) node.textContent = text
    return node
  }
  const inline = (parent, inlines) => {
    for (const span of inlines) {
      if (span.type === 'br') parent.append(make('br'))
      else if (span.type === 'text') parent.append(doc.createTextNode(span.text))
      else parent.append(make(span.type, span.text))
    }
    return parent
  }
  const fragment = doc.createDocumentFragment()
  for (const block of parseMarkdown(source)) {
    if (block.type === 'ul' || block.type === 'ol') {
      const list = make(block.type)
      for (const item of block.items) list.append(inline(make('li'), item))
      fragment.append(list)
    } else {
      const node = inline(make('p'), block.inlines)
      if (block.type === 'h') node.className = 'cloud2-md-h'
      fragment.append(node)
    }
  }
  return fragment
}

function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text != null) node.textContent = text
  return node
}

// Magic sparkles: three four-point stars of different sizes, stroked like the nav icons.
const ICON = '<svg class="cloud2-sparkles" viewBox="0 0 24 24" aria-hidden="true">' +
  '<path class="s1" d="M9.5 6.5Q10.4 12.6 16.5 13.5Q10.4 14.4 9.5 20.5Q8.6 14.4 2.5 13.5Q8.6 12.6 9.5 6.5Z"/>' +
  '<path class="s2" d="M18 2Q18.4 4.6 21 5Q18.4 5.4 18 8Q17.6 5.4 15 5Q17.6 4.6 18 2Z"/>' +
  '<path class="s3" d="M19 16.5Q19.3 18.2 21 18.5Q19.3 18.8 19 20.5Q18.7 18.8 17 18.5Q18.7 18.2 19 16.5Z"/></svg>'
const GAP = 14
const CLOSE_MS = 200

/**
 * Pure: the free vertical band between the page header and the playback footer,
 * as [top, bottom] offsets in px. Falls back to fixed insets when either is missing.
 * The toggle and the panel anchor their bottom-left corner at `bottom`; the
 * panel grows upward and its height is capped at bandHeight(...).
 */
export function freeBand(headerBottom, footerTop, viewportHeight, gap = GAP) {
  const top = Number.isFinite(headerBottom) ? headerBottom + gap : 200
  const bottom = Number.isFinite(footerTop) ? Math.max(gap, viewportHeight - footerTop + gap) : 120
  return [Math.round(top), Math.round(bottom)]
}

/** Pure: the panel's max height inside the band, never below `min`. */
export function bandHeight([top, bottom], viewportHeight, min = 160) {
  return Math.max(min, Math.round(viewportHeight - top - bottom))
}

/**
 * Mount the chat. `submit(specs)` must run the batch (Modal or local) and resolve
 * ExperimentResult[]; `onResults(results, specs)` is optional.
 */
export function mountChat({submit, onResults, fetchImpl} = {}) {
  if (typeof location !== 'undefined' && location.protocol === 'file:') return null
  const doFetch = fetchImpl || ((...args) => fetch(...args))
  const messages = []
  let pending = false

  const toggle = el('button', 'cloud2-chat-toggle')
  toggle.type = 'button'
  toggle.innerHTML = ICON + '<span>Cloud² agent</span>'
  toggle.title = 'Cloud² agent: proposes experiments for the local solver'
  toggle.setAttribute('aria-expanded', 'false')
  toggle.setAttribute('aria-controls', 'cloud2-chat')

  const panel = el('section', 'cloud2-chat')
  panel.id = 'cloud2-chat'
  panel.hidden = true
  panel.classList.add('closed')
  panel.setAttribute('aria-label', 'Cloud² agent chat')

  const head = el('div', 'cloud2-chat-head')
  head.tabIndex = 0
  head.setAttribute('role', 'group')
  head.setAttribute('aria-label', 'Move Cloud² agent with arrow keys')
  head.title = 'Drag to move · Double-click to reset position'
  const title = el('strong')
  title.innerHTML = ICON
  title.append('Cloud² agent')
  const note = el('small', null, 'Proposes experiments · the solver computes them')
  const close = el('button', 'cloud2-chat-close', '×')
  close.type = 'button'
  close.setAttribute('aria-label', 'Close Cloud² agent')
  head.append(el('div', null), close)
  head.firstChild.append(title, note)

  const log = el('div', 'cloud2-chat-log')
  log.setAttribute('role', 'log')
  log.setAttribute('aria-live', 'polite')
  log.append(el('p', 'cloud2-chat-hint',
    'Ask a question with any numbers you need, e.g. “Could dust from western Algeria reach ' +
    'Germany around 30 March 2024? 200 parcels, 72 h, both levels, 30-minute steps.”'))
  log.append(el('p', 'cloud2-chat-credit', 'Powered by Claude'))

  const form = el('form', 'cloud2-chat-form')
  const input = el('textarea')
  input.rows = 2
  input.placeholder = 'Ask a research question…'
  input.setAttribute('aria-label', 'Message to the Cloud² agent')
  const send = el('button', 'cloud2-chat-send', 'Send')
  send.type = 'submit'
  form.append(input, send)
  panel.append(head, log, form)
  document.body.append(panel, toggle)

  // Anchor the toggle and the panel bottom-left, just above the playback footer;
  // the panel grows upward and stays below the header.
  function layout() {
    const header = document.querySelector('header')?.getBoundingClientRect()
    const footer = document.querySelector('footer')?.getBoundingClientRect()
    const band = freeBand(header?.bottom, footer?.top, window.innerHeight)
    for (const node of [panel, toggle]) node.style.setProperty('--chat-bottom', band[1] + 'px')
    panel.style.setProperty('--chat-max', bandHeight(band, window.innerHeight) + 'px')
  }
  layout()
  window.addEventListener('resize', layout)
  if (window.ResizeObserver) {
    const observer = new window.ResizeObserver(layout)
    for (const node of document.querySelectorAll('header, footer')) observer.observe(node)
  }
  const fit = makeDraggable(panel, head)
  // makeDraggable positions by left/top; drop the bottom anchor while moved,
  // and restore it when a double-click resets the position.
  head.addEventListener('pointerdown', event => {
    if (event.button === 0 && event.isPrimary && !event.target.closest('button')) panel.style.bottom = 'auto'
  })
  head.addEventListener('keydown', event => {
    if (event.target === head && event.key.startsWith('Arrow')) panel.style.bottom = 'auto'
  })
  head.addEventListener('dblclick', event => {
    if (!event.target.closest('button')) panel.style.removeProperty('bottom')
  })

  // Open grows the panel out of the toggle's corner; close plays it in reverse,
  // then hides it. Esc, × and the toggle all go through here.
  let isOpen = false
  let closeTimer = 0
  function setOpen(open) {
    if (open === isOpen) return
    isOpen = open
    clearTimeout(closeTimer)
    toggle.setAttribute('aria-expanded', String(open))
    toggle.classList.toggle('away', open)
    if (open) {
      panel.hidden = false
      layout()
      fit()
      void panel.offsetWidth // Commit the closed state so the transition runs.
      panel.classList.remove('closed')
      input.focus({preventScroll: true})
    } else {
      panel.classList.add('closed')
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      closeTimer = setTimeout(() => { if (!isOpen) panel.hidden = true }, reduced ? 90 : CLOSE_MS)
      toggle.focus({preventScroll: true})
    }
  }
  toggle.addEventListener('click', () => setOpen(!isOpen))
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
  const reply = text => {
    const node = el('div', 'cloud2-msg cloud2-assistant cloud2-md')
    node.append(renderMarkdown(text || '(no reply)'))
    return add(node)
  }
  // Animated "thinking" line while a request is pending; static with reduced motion.
  function thinking(text) {
    const node = el('div', 'cloud2-msg cloud2-status cloud2-thinking')
    node.setAttribute('role', 'status')
    const dots = el('span', 'cloud2-dots')
    dots.setAttribute('aria-hidden', 'true')
    dots.append(el('i'), el('i'), el('i'))
    node.append(dots, el('span', 'cloud2-thinking-text', text))
    add(node)
    return () => node.remove()
  }
  const error = text => {
    const node = bubble('error', text)
    node.setAttribute('role', 'alert')
    return node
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
      let done = thinking('Running the experiment…')
      try {
        const results = await submit(specs)
        done()
        if (!Array.isArray(results) || !results.length) throw new Error('The local run returned no results.')
        run.textContent = 'Computed'
        try { onResults?.(results, specs) } catch (e) { console.error(e) }
        done = thinking('Interpreting computed results…')
        const answer = await postPlan({mode: 'explain', question, results, receptor_box: receptor || null}, doFetch)
        done()
        const node = add(el('div', 'cloud2-msg cloud2-explain'))
        const body = el('div', 'cloud2-md')
        body.append(renderMarkdown(answer.reply || '(no reply)'))
        node.append(el('span', 'cloud2-explain-label', 'Interpretation of computed results'), body)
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
    const done = thinking('Cloud² agent is planning…')
    try {
      const result = await postPlan({mode: 'plan', messages}, doFetch)
      done()
      const specs = Array.isArray(result.specs) ? result.specs : []
      reply(result.reply)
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

  // ?chat opens the Cloud² agent on load, for demos and screenshots.
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('chat')) setOpen(true)

  return {open: () => setOpen(true), close: () => setOpen(false), panel, toggle}
}
