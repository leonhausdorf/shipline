// The live preview (out/preview.html): the same drawing as the raster check (page.js), made usable. Cards open above
// their anchor while it is pointed at, hover groups light together, links underline, and the toolbar switches theme
// and zoom. Build and judge a change here first, then look at it once in the app.

/* global shown, open */
const lit = new Map()

/** The inline styles a Box or Text takes while lit, from the hover props page.js keeps on the element. */
function hoverStyle(el) {
  const hover = JSON.parse(el.dataset.hov ?? '{}')
  const style = {}
  if (hover.backgroundColor) style.background = hover.backgroundColor
  if (hover.color) style.color = hover.color
  if (hover.borderColor) style.borderColor = hover.borderColor
  if (hover.display === 'flex') style.display = 'flex'
  for (const side of ['top', 'bottom']) if (typeof hover[side] === 'number') style[side] = `${hover[side]}lh`
  for (const side of ['left', 'right']) if (typeof hover[side] === 'number') style[side] = `${hover[side]}ch`
  return style
}

function light(el, on) {
  if (on && !lit.has(el)) {
    const style = hoverStyle(el)
    lit.set(el, Object.fromEntries(Object.keys(style).map(key => [key, el.style[key]])))
    Object.assign(el.style, style)
  } else if (!on && lit.has(el)) {
    Object.assign(el.style, lit.get(el))
    lit.delete(el)
  }
}

/** Everything that lights with `el`: its own hover, the hovers beneath a keyed Box, and every member of its group. */
function membersOf(el) {
  const band = el.closest('.band') ?? document
  const out = new Set()
  const scope = el.dataset.hov ? JSON.parse(el.dataset.hov).scope : undefined
  if (scope) band.querySelectorAll('[data-hov]').forEach(m => JSON.parse(m.dataset.hov).scope === scope && out.add(m))
  else if (el.dataset.hov) out.add(el)
  if (el.dataset.k) el.querySelectorAll('[data-hov]').forEach(m => !JSON.parse(m.dataset.hov).scope && m.closest('.card') === el.closest('.card') && out.add(m))
  return out
}

let openCard = null
let closing = 0
function show(card) {
  clearTimeout(closing)
  if (openCard === card) return
  if (openCard !== null) openCard.classList.remove('open')
  openCard = card
  open(card)
}
function hideSoon() {
  clearTimeout(closing)
  closing = setTimeout(() => {
    openCard?.classList.remove('open')
    openCard = null
  }, 120)
}

for (const band of document.querySelectorAll('.band')) {
  band.addEventListener('pointerover', e => {
    const target = e.target instanceof Element ? e.target : null
    if (target === null) return
    // Hover: every hover source between the pointer and the band lights, with its members.
    const sources = []
    for (let el = target; el !== null && el !== band; el = el.parentElement) if (el.dataset.hov || el.dataset.k) sources.push(el)
    const now = new Set(sources.flatMap(el => [...membersOf(el)]))
    for (const el of [...lit.keys()]) if (el.closest('.band') === band && !now.has(el)) light(el, false)
    for (const el of now) light(el, true)
    // Cards: the nearest anchor with a card of its own opens it; a card that is pointed at stays.
    const inCard = target.closest('.card')
    if (inCard) return show(inCard)
    const anchor = target.closest('.x[data-k$="-card"]')
    const card = anchor?.querySelector(':scope > .card')
    if (card) show(card)
    else hideSoon()
  })
  band.addEventListener('pointerleave', () => {
    for (const el of [...lit.keys()]) if (el.closest('.band') === band) light(el, false)
    hideSoon()
  })
}

// Toolbar: theme and zoom, remembered for the next build.
const bar = document.getElementById('bar')
const remember = (key, value) => {
  try {
    localStorage.setItem(`shipline-preview-${key}`, value)
  } catch {
    // A file opened as data: has no storage; the choice then lasts until the next load.
  }
}
const recall = key => {
  try {
    return localStorage.getItem(`shipline-preview-${key}`)
  } catch {
    return null
  }
}
function setTheme(theme) {
  document.documentElement.dataset.theme = theme
  remember('theme', theme)
  bar.querySelectorAll('[data-theme]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.theme === theme)))
}
function setZoom(zoom) {
  document.getElementById('stage').style.zoom = zoom
  remember('zoom', zoom)
  bar.querySelectorAll('[data-zoom]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.zoom === zoom)))
}
bar.addEventListener('click', e => {
  const button = e.target instanceof Element ? e.target.closest('button') : null
  if (button?.dataset.theme) setTheme(button.dataset.theme)
  if (button?.dataset.zoom) setZoom(button.dataset.zoom)
})
document.getElementById('filter').addEventListener('input', e => {
  const words = e.target.value.toLowerCase().split('|').filter(Boolean)
  document.querySelectorAll('#bands section').forEach(s => (s.hidden = words.length > 0 && !words.some(w => s.textContent.toLowerCase().includes(w))))
})
setTheme(recall('theme') ?? 'dark')
setZoom(recall('zoom') ?? '1')
