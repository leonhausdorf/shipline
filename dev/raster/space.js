// Measures every distance between two visible neighbours, on every surface, against the scale of hooks/space.ts.
// What counts is what the eye sees: the edge of an image, a button or the letters of a text across, the line box of
// a text down. Padding, invisible borders, spacers and hidden parts belong to the distance, not to the thing.

/* global box, DATA */
const SCALE = {
  // 4 tight, 8 near, 12 group, 16 apart, 24 section.
  down: [4, 8, 12, 16, 24],
  across: [8, 16],
  // Around a line, between the sections of a window, inside a badge.
  line: 12,
  section: 24,
  badge: 8,
  // From the icon to its word inside a badge.
  toWord: 4,
}
/** Roles of a text: size, weight and whether it is quiet. Everything else is one look too many. */
const ROLES = {
  title: ['15/580', '14/580', '13/700'],
  name: ['14/580', '13/580', '13/700'],
  section: ['14/580/dim', '13/700/dim'],
  body: ['14/400', '13/400'],
  side: ['14/400/dim', '13/400/dim', '13/500'],
}
const KNOWN = new Set(Object.values(ROLES).flat())

const join = rects => (rects.length === 0 ? null : { left: Math.min(...rects.map(r => r.left)), right: Math.max(...rects.map(r => r.right)), top: Math.min(...rects.map(r => r.top)), bottom: Math.max(...rects.map(r => r.bottom)) })
const meet = (r, c) => {
  const out = { left: Math.max(r.left, c.left), right: Math.min(r.right, c.right), top: Math.max(r.top, c.top), bottom: Math.min(r.bottom, c.bottom) }
  return out.right - out.left < 0.1 || out.bottom - out.top < 0.1 ? null : out
}
const plainRect = r => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom })
const isClear = value => value === 'transparent' || /^rgba\(.*, 0\)$/.test(value)

/** The visible bounds of an element, null if there is nothing to see. */
function ink(el) {
  const style = getComputedStyle(el)
  if (style.display === 'none' || el.classList.contains('card')) return null
  if (el.classList.contains('svg')) {
    if (el.dataset.blank) return null
    const r = plainRect(box(el))
    // Card icons carry their 8 px to the text inside the image: 16 px icon in a 24 px image.
    return r.right - r.left === 24 && r.bottom - r.top === 20 ? { ...r, right: r.left + 16 } : r
  }
  if (el.matches('.t, a:not(.iconlink), button.plain')) {
    const range = document.createRange()
    range.selectNodeContents(el)
    const words = [...range.getClientRects()].filter(r => r.width > 0)
    const color = getComputedStyle(el.matches('.t') ? el : (el.querySelector('.t') ?? el)).color
    if (words.length === 0 || el.textContent.trim() === '' || isClear(color)) return null
    const across = join(words)
    const line = style.display === 'inline' ? el.parentElement : el
    const down = el.matches('button') ? across : box(line)
    return meet({ left: across.left, right: across.right, top: down.top, bottom: down.bottom }, { ...plainRect(box(el)), top: -1e6, bottom: 1e6 })
  }
  if (el.matches('button, .fld, .md')) return plainRect(box(el))
  const isFilled = el.classList.contains('x') && !isClear(style.backgroundColor)
  const all = join([...(isFilled ? [plainRect(box(el))] : []), ...[...el.children].map(ink).filter(Boolean)])
  return all !== null && style.overflow === 'hidden' ? meet(all, box(el)) : all
}

const isRule = el => box(el).height > 0 && box(el).height <= 1.5 && el.classList.contains('x') && !isClear(getComputedStyle(el).backgroundColor)
const nameOf = el => (el.textContent.trim() || el.querySelector('title, img')?.alt || el.querySelector('[title]')?.title || el.title || 'Bild').replace(/\s+/g, ' ').slice(0, 28)

/** Every distance in `root`: axis, px, between what, and what it may be. */
function distances(root) {
  const out = []
  for (const parent of [root, ...root.querySelectorAll('.x')]) {
    if (parent !== root && parent.closest('.card') !== root.closest('.card')) continue
    const style = getComputedStyle(parent)
    const items = [...parent.children].map(el => ({ el, r: ink(el) })).filter(one => one.r !== null)
    const isColumn = style.flexDirection === 'column'
    const isLoose = style.justifyContent === 'space-between' || [...parent.children].some(el => Number(getComputedStyle(el).flexGrow) > 0)
    for (let i = 1; i < items.length; i++) {
      const [a, b] = [items[i - 1], items[i]]
      const between = `„${nameOf(a.el)}“ und „${nameOf(b.el)}“`
      const wraps = !isColumn && b.r.left < a.r.right - 1 && b.r.top > a.r.top + 4
      const px = isColumn ? b.r.top - a.r.bottom : wraps ? b.r.top - Math.max(...items.slice(0, i).map(one => one.r.bottom)) : b.r.left - a.r.right
      // Rules sit in a centred wrapper.
      const lined = isColumn && [a.el, b.el].some(el => isRule(el) || (el.firstElementChild !== null && isRule(el.firstElementChild)))
      out.push({ axis: isColumn || wraps ? 'down' : 'across', px, between, kind: lined ? 'line' : isLoose && !isColumn && !wraps ? 'loose' : 'fixed' })
    }
  }
  return out
}

/** Checks one drawn surface. `slack` is what the font may add across. */
function measureSpace(root, where, out, seen, slack = 0.6) {
  const fault = (rule, text) => out.push({ ...where, rule, seen: text })
  for (const one of distances(root)) {
    seen.push({ surface: where.surface, axis: one.axis, px: Math.round(one.px * 10) / 10, kind: one.kind })
    const off = one.axis === 'across' ? slack : 0.6
    if (one.kind === 'line') {
      if (Math.abs(one.px - SCALE.line) > off) fault(`${SCALE.line} px um eine Linie`, `${one.px.toFixed(1)} px zwischen ${one.between}`)
    } else if (one.kind === 'loose') {
      if (one.px < SCALE.across[0] - off) fault(`Mindestens ${SCALE.across[0]} px nebeneinander`, `${one.px.toFixed(1)} px zwischen ${one.between}`)
    } else if (!SCALE[one.axis].some(px => Math.abs(px - one.px) <= off * (one.axis === 'across' ? px / 8 : 1))) {
      // Number and title of a ticket in a list are two lines of one thing.
      if (one.axis === 'down' && Math.abs(one.px) <= off) continue
      fault(`Abstand aus der Skala (${SCALE[one.axis].join(', ')} px ${one.axis === 'down' ? 'untereinander' : 'nebeneinander'})`, `${one.px.toFixed(1)} px zwischen ${one.between}`)
    }
  }
  for (const text of root.querySelectorAll('.t')) {
    if (text.closest('.card') !== root.closest('.card') || ink(text) === null) continue
    const style = getComputedStyle(text)
    if (style.fontFamily.includes('mono')) continue
    const outer = text.parentElement.closest('.t')
    if (outer !== null) continue
    const look = `${parseFloat(style.fontSize)}/${style.fontWeight}${text.dataset.dim ? '/dim' : ''}`
    if (!KNOWN.has(look)) fault('Text in einer der festgelegten Rollen', `${look} bei „${nameOf(text)}“`)
  }
}

/** Sections of a window stand 24 px apart, all of them. */
function measureSections(root, where, out) {
  const items = [...root.children].map(el => ({ el, r: ink(el) })).filter(one => one.r !== null)
  for (let i = 1; i < items.length; i++) {
    const px = items[i].r.top - items[i - 1].r.bottom
    if (Math.abs(px - SCALE.section) > 0.6) out.push({ ...where, rule: `${SCALE.section} px zwischen Abschnitten`, seen: `${px.toFixed(1)} px zwischen „${nameOf(items[i - 1].el)}“ und „${nameOf(items[i].el)}“` })
  }
}

/** Inside a badge, in every font: 8 px to the edge on both sides, 4 px from the icon to its word. */
function measureBadges(out) {
  const host = document.createElement('div')
  host.style.cssText = 'position:absolute;left:0;top:0;opacity:0'
  document.body.appendChild(host)
  const done = new Set()
  for (const image of document.querySelectorAll('.svg img')) {
    const source = decodeURIComponent(image.getAttribute('src').split(',').slice(1).join(','))
    if (done.has(source)) continue
    done.add(source)
    // Badges and chips only: their text ends the image. Labels without a surface have no edge, avatars centre their initials.
    if (!/<text x="\d+" y="(8\.6|9\.4)"[^>]*>[^<]*<\/text>(<style>.*<\/style>)?<\/svg>$/.test(source) || source.includes('translate(0 0)')) continue
    host.innerHTML = source
    const svg = host.firstElementChild
    const text = [...svg.querySelectorAll(':scope > text')].pop()
    if (text.textContent === '') continue
    // Of two joined halves the text may be in the first one.
    const edge = [...svg.querySelectorAll(':scope > path, :scope > rect')].map(el => el.getBBox()).map(b => b.x + b.width).filter(x => x > text.getBBox().x + 1).sort((x, y) => x - y)[0]
    const tail = edge - text.getBBox().x - text.getBBox().width
    // Icons stand on a grid of 12 px, with a mark at their corner 16 px, in chips they say their size themselves.
    const at = Number(text.getAttribute('x'))
    const icon = [...svg.querySelectorAll(':scope > g[transform], :scope > svg')]
      .filter(el => el.childElementCount > 0 && !/scale/.test(el.getAttribute('transform') ?? ''))
      .map(el => (el.localName === 'svg' ? { x: Number(el.getAttribute('x')), size: Number(el.getAttribute('width')) } : { x: Number(/\(([\d.]+)/.exec(el.getAttribute('transform'))[1]), size: el.querySelector('mask') === null ? 12 : 16 }))
      .filter(one => one.x < at)
      .sort((one, two) => two.x - one.x)[0]
    const start = [...svg.querySelectorAll(':scope > path, :scope > rect')].map(el => el.getBBox()).filter(b => b.height > 16 && b.x < at).map(b => b.x).sort((x, y) => y - x)[0]
    const lead = (icon?.x ?? at) - start
    if (Math.abs(lead - SCALE.badge) > 0.6) out.push({ case: 'Plaketten', width: '', rule: `${SCALE.badge} px vor dem Inhalt`, seen: `${lead.toFixed(1)} px bei „${text.textContent}“` })
    const toWord = icon === undefined ? SCALE.toWord : at - icon.x - icon.size
    if (Math.abs(toWord - SCALE.toWord) > 0.6) out.push({ case: 'Plaketten', width: '', rule: `${SCALE.toWord} px vom Symbol zum Wort`, seen: `${toWord.toFixed(1)} px bei „${text.textContent}“` })
    if (Math.abs(tail - SCALE.badge) > 1) out.push({ case: 'Plaketten', width: '', rule: `${SCALE.badge} px nach dem Text`, seen: `${tail.toFixed(1)} px bei „${text.textContent}“` })
  }
  host.remove()
}
