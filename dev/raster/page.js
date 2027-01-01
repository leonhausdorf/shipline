// Runs in the headless browser: draws the trees from `claude plugin test` with the rules of the desktop app
// and measures every card against the grid of shipline. The rules were read from the app bundle (ion-dist.asar) in
// December 2026 and are written here in the app's own units, so the browser computes what the app computes:
// widths in `ch` (the "0" of the system font, 7.55 px for Segoe UI at 14 px), heights in `lh` (20 px), spacing down
// in half lines (`.5lh`, 10 px) and across in `ch`. Checked against screenshots of the Code tab.

/* global DATA */
// Theme keys of the app and the tokens they draw with (page.css holds the values for light and dark).
const COLORS = { text: 'var(--cds-text-primary)', inactive: 'var(--cds-text-secondary)', subtle: 'var(--cds-text-secondary)', error: 'var(--cds-text-danger)', success: 'var(--cds-text-success)', warning: 'var(--cds-text-warning)', claude: 'var(--cds-fill-brand)', permission: 'var(--cds-text-accent)', suggestion: 'var(--cds-text-accent)' }
const color = value => COLORS[value] ?? value

// The grid of all cards, as in hooks/register.tsx.
const RULE = { width: 332, icon: [24, 20], line: 20, maxHeight: 400, tagGap: 16, bandHeight: 40, above: 8 }
// Distances are checked in space.js, for every surface alike. Here: what only the ticket preview has.
const PREVIEW_RULE = { chip: 20, avatar: 16 }
// Type scale of the app: size and line height in px; title in the display face.
const SIZES = { caption: [12, 17], footnote: [13, 17], body: [14, 20], heading: [15, 20], title: [22, 28] }
const WEIGHTS = { regular: 400, medium: 500, semibold: 580, bold: 600 }
// Named spacing steps: margin and gap use the gap scale, padding the pad scale (compact steps of the Code tab).
const STEPS = { gap: { xs: '8px', sm: '12px', md: '16px', lg: '28px', xl: '40px' }, pad: { xs: '6px', sm: '8px', md: '10px', lg: '14px', xl: '22px' } }

const esc = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

/** The surface being drawn. VS Code knows no named steps and counts down in whole lines (--engine-row-unit in page.css). */
let surface = 'desktop'

/** A spacing value as the app writes it: across in `ch`, down in half lines, or a named step. */
function space(value, axis, scale) {
  if (surface === 'desktop' && typeof value === 'string' && STEPS[scale][value]) return STEPS[scale][value]
  if (typeof value !== 'number') return undefined
  return axis === 'across' ? `${value}ch` : `calc(${value} * var(--engine-row-unit, .5lh))`
}
/** A size: numbers in `unit`, percentages as they are. */
const size = (value, unit) => (typeof value === 'number' ? `${value}${unit}` : typeof value === 'string' && /^\d+(\.\d+)?%$/.test(value) ? value : undefined)

function boxStyle(p, kids) {
  const out = ['display:flex', `flex-direction:${p.flexDirection ?? 'row'}`]
  if (p.position === 'absolute') {
    out.push('position:absolute')
    for (const [side, unit] of [['top', 'lh'], ['bottom', 'lh'], ['left', 'ch'], ['right', 'ch']]) if (typeof p[side] === 'number') out.push(`${side}:${p[side]}${unit}`)
  } else if (kids.some(k => k && typeof k === 'object' && k.type === 'Box' && k.props?.position === 'absolute')) out.push('position:relative')
  for (const [css, key] of [['flex-grow', 'flexGrow'], ['flex-shrink', 'flexShrink'], ['flex-wrap', 'flexWrap'], ['align-items', 'alignItems'], ['align-self', 'alignSelf'], ['justify-content', 'justifyContent']]) if (key in p) out.push(`${css}:${p[key]}`)
  if ('gap' in p) out.push(`gap:${space(p.gap, 'down', 'gap')} ${space(p.gap, 'across', 'gap')}`)
  if ('columnGap' in p) out.push(`column-gap:${space(p.columnGap, 'across', 'gap')}`)
  if ('rowGap' in p) out.push(`row-gap:${space(p.rowGap, 'down', 'gap')}`)
  for (const [css, key, unit] of [['width', 'width', 'ch'], ['height', 'height', 'lh'], ['min-width', 'minWidth', 'ch'], ['min-height', 'minHeight', 'lh']]) {
    const value = size(p[key], unit)
    if (value !== undefined) out.push(`${css}:${value}`)
  }
  // A bordered Box: 1 px border, 8 px corners and 10 by 14 px inside unless its own padding says otherwise.
  if (typeof p.borderStyle === 'string' && p.borderStyle !== '') out.push('padding:10px 14px')
  for (const [kind, scale] of [['margin', 'gap'], ['padding', 'pad']]) {
    for (const [side, axis] of [['Top', 'down'], ['Bottom', 'down'], ['Left', 'across'], ['Right', 'across']]) {
      const value = space(p[kind + side] ?? p[kind + (axis === 'down' ? 'Y' : 'X')] ?? p[kind], axis, scale)
      if (value !== undefined) out.push(`${kind}-${side.toLowerCase()}:${value}`)
    }
  }
  if (typeof p.borderStyle === 'string' && p.borderStyle !== '') {
    out.push('border:1px solid var(--cds-border)', p.borderStyle === 'round' ? 'border-radius:12px' : 'border-radius:8px')
    if (p.borderColor) out.push(`border-color:${color(p.borderColor)}`)
  }
  if (p.backgroundColor) out.push(`background-color:${color(p.backgroundColor)}`)
  if (p.overflow) out.push(`overflow:${p.overflow}`)
  if (p.display === 'none') out.push('display:none')
  return out.join(';')
}

function textStyle(p, kids) {
  const out = []
  if (p.color && p.dimColor) out.push(`color:color-mix(in srgb,${color(p.color)} 60%,transparent)`)
  else if (p.dimColor) out.push('color:var(--cds-text-secondary)')
  else if (p.color) out.push(`color:${color(p.color)}`)
  if (p.backgroundColor) out.push(`background-color:${color(p.backgroundColor)}`)
  if (p.size && SIZES[p.size]) out.push(`font-size:${SIZES[p.size][0]}px`, `line-height:${SIZES[p.size][1]}px`)
  const weight = WEIGHTS[p.weight] ?? (p.bold ? WEIGHTS.semibold : undefined)
  if (weight) out.push(`font-weight:${weight}`)
  if (p.italic) out.push('font-style:italic')
  const line = [p.underline ? 'underline' : '', p.strikethrough ? 'line-through' : ''].filter(Boolean).join(' ')
  if (line) out.push(`text-decoration:${line}`)
  if (p.mono) out.push('font-family:"Cascadia Mono", Consolas, monospace')
  if (p.wrap === undefined || p.wrap === 'wrap') {
    out.push('white-space:pre-wrap', 'overflow-wrap:anywhere')
    // Words of at most 24 characters break only between words; a single such word does not break at all.
    const words = kids.filter(k => typeof k === 'string').join('').split(/\s+/).filter(Boolean)
    if (words.every(w => w.length <= 24)) out.push('overflow-wrap:break-word')
    if (words.length === 1 && !/\s/.test(kids.join(''))) out.push('white-space:pre')
  } else {
    // "clip" and "truncate": an inline block on one line; truncate ends in an ellipsis.
    out.push('display:inline-block', 'max-width:100%', 'white-space:pre', 'overflow:hidden', 'min-width:0', 'vertical-align:top')
    if (p.wrap !== 'clip') out.push('text-overflow:ellipsis')
  }
  return out.join(';')
}

const hasPart = (kids, type) => JSON.stringify(kids).includes(`"type":"${type}"`)

function draw(node, inCard) {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return esc(node)
  if (Array.isArray(node)) return node.map(child => draw(child, inCard)).join('')
  const p = node.props ?? {}
  const kids = node.children ?? []
  switch (node.type) {
    case 'Svg': {
      // As in the app: an image, so the Svg's own light/dark rules follow the page's color scheme.
      const title = (p.source.match(/<title>([^<]*)<\/title>/) ?? [])[1] ?? p.alt ?? ''
      const blank = /^<svg[^>]*>(<title>[^<]*<\/title>)?<\/svg>$/.test(p.source) ? ' data-blank="1"' : ''
      return `<span class="svg"${blank} title="${esc(title)}" style="width:${p.width}px;height:${p.height}px"><img alt="${esc(p.alt ?? '')}" width="${p.width}" height="${p.height}" draggable="false" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(p.source)}"></span>`
    }
    case 'Link':
      // A link holding an Svg draws as a small inline row, icon and text centred.
      return hasPart(kids, 'Svg') ? `<a href="#" class="iconlink">${draw(kids, inCard)}</a>` : `<a href="#">${kids.length ? draw(kids, inCard) : esc(p.label ?? p.href ?? '')}</a>`
    case 'Button': {
      // A Button holding an Svg or a Box is a card button: no frame, 10 px inside (none when plain), fill on hover.
      if (hasPart(kids, 'Svg') || hasPart(kids, 'Box')) return `<span class="cardbtn" style="padding:${p.plain ? 0 : 10}px">${draw(kids, inCard)}</span>`
      const cls = [p.plain ? 'plain' : '', p.dimColor ? 'dim' : ''].filter(Boolean).join(' ')
      return `<button class="${cls}">${kids.length ? `<span>${draw(kids, inCard)}</span>` : `<span>${esc(p.label ?? '')}</span>`}</button>`
    }
    case 'Text': {
      // Hover colors of a group are kept aside, so the grid view can show the pointed-at state.
      // The engine puts hover on the node, as for Boxes.
      const hov = node.hover ?? p.hover
      const lit = hov?.color ? ` data-hover="${esc(color(hov.color))}"` : ''
      const hovText = hov ? ` data-hov="${esc(JSON.stringify(hov))}"` : ''
      return `<span class="t"${p.dimColor ? ' data-dim="1"' : ''}${lit}${hovText} style="${textStyle(p, kids)}">${draw(kids, inCard)}</span>`
    }
    case 'Box': {
      const hover = node.hover ?? p.hover ?? {}
      if (p.position === 'absolute' && p.display === 'none' && hover.display === 'flex') {
        const group = hover.scope ? ` data-scope="${esc(hover.scope)}"` : ''
        return `<div class="card"${group} style="flex-direction:${p.flexDirection ?? 'row'}">${draw(kids, true)}</div>`
      }
      const key = p.key ?? node.key ?? ''
      // A row Box without alignItems centres its inline children, as the app's data-engine-row does.
      const row = (p.flexDirection ?? 'row') === 'row' && !('alignItems' in p) && !p.mono ? ' row' : ''
      // A Box revealed by a hover group (scope) keeps its layout and stays hidden until the grid view lights it.
      const reveal = p.display === 'none' && hover.display === 'flex' && hover.scope ? ' reveal' : ''
      // A Box that lights on hover: its fill may reach into the card's padding (negative margin), its content may not.
      const frame = hover.backgroundColor ? ' hoverframe' : ''
      const fill = hover.backgroundColor ? ` data-hoverbg="${esc(color(hover.backgroundColor))}"` : ''
      const group = hover.scope ? ` data-scope="${esc(hover.scope)}"` : ''
      // The hover props as the preview applies them (preview.js).
      const hov = Object.keys(hover).length > 0 ? ` data-hov="${esc(JSON.stringify(hover))}"` : ''
      return `<div class="x${row}${reveal}${frame}"${fill}${group}${hov} data-k="${esc(key)}" style="${boxStyle(p, kids)}">${draw(kids, inCard)}</div>`
    }
    // Fields draw as the app's own controls: label above, field below, its button.
    case 'Input':
      return `<div class="fld"><label>${esc(p.label ?? '')}</label><div class="inp" style="min-height:${20 * (p.rows ?? 1) + 12}px">${esc(p.value || p.placeholder || '')}</div>${p.submitLabel ? `<button>${esc(p.submitLabel)}</button>` : ''}</div>`
    case 'Select':
      return `<div class="fld"><label>${esc(p.label ?? '')}</label><div class="inp">${esc((p.options ?? []).find(o => o.value === p.value)?.label ?? p.value)}</div></div>`
    case 'Markdown':
      return `<div class="md">${esc(p.text)}</div>`
    default:
      return draw(kids, inCard)
  }
}

const shown = DATA.filter(one => one.tree !== null && one.surface === 'desktop' && one.label === 'Leiste')
// Windows of both apps and the band in VS Code.
const others = DATA.filter(one => one.tree !== null && one.surface !== 'terminal' && !shown.includes(one))
document.getElementById('others').innerHTML = others
  .map((one, i) => {
    surface = one.surface
    const width = one.label === 'Leiste' ? Math.round(one.bodyColumns * 7.2) : 380
    const html = `<section class="s-${surface}"><h3>${esc(one.name)} · ${esc(one.label)} · ${surface === 'vscode' ? 'VS Code' : 'Desktop'}${one.label === 'Leiste' ? ` · ${one.bodyColumns} Spalten` : ''}</h3><div class="${one.label === 'Leiste' ? 'vsband' : 'pane'}" data-o="${i}" style="width:${width}px">${draw(one.tree, false)}</div></section>`
    surface = 'desktop'
    return html
  })
  .join('')
document.getElementById('bands').innerHTML = shown
  .map((one, i) => `<section><h3>${esc(one.name)} · ${one.bodyColumns} Spalten</h3><div class="band" data-i="${i}" style="width:${Math.round(one.bodyColumns * 7.65) + 20}px"><div class="host">${draw(one.tree, false)}</div><div class="g"></div></div></section>`)
  .join('')

const box = el => el.getBoundingClientRect()
const near = (a, b) => Math.abs(a - b) < 0.6
/** Number of text lines in an element, independent of how far its box is stretched. */
function lines(el) {
  const range = document.createRange()
  range.selectNodeContents(el)
  // A span and the letters in it differ by a few px in height: the same line.
  const middles = [...range.getClientRects()].filter(r => r.width > 0).map(r => r.top + r.height / 2).sort((a, b) => a - b)
  return middles.filter((y, i) => i === 0 || y - middles[i - 1] > 8).length
}

/** Shows one card above its anchor, as the app does. */
function open(card) {
  card.classList.add('open')
  const anchor = box(card.parentElement)
  const own = box(card)
  card.style.top = `${anchor.top - RULE.above - own.height}px`
  card.style.left = `${Math.max(8, Math.min(anchor.left, innerWidth - own.width - 8))}px`
}

function measureCard(card, where, out) {
  const fault = (rule, seen) => out.push({ ...where, rule, seen })
  const body = card.firstElementChild
  if (body === null) return fault('Karte ohne Inhalt', '')
  const b = box(body)
  const isPreview = isPreviewBody(body)
  // Every card fills the widest one the app allows, 360 px less 14 px padding on either side, in every font.
  if (!near(b.width, RULE.width)) fault(`Kartenbreite ${RULE.width} px`, `${b.width.toFixed(1)} px`)
  if (box(card).height > RULE.maxHeight) fault(`Karte höchstens ${RULE.maxHeight} px hoch`, `${box(card).height.toFixed(0)} px`)
  for (const el of body.querySelectorAll('*')) {
    if (el.classList.contains('hoverframe')) continue
    // What a clipping ancestor cuts off is not visible: measure the ancestor instead.
    const clip = el.parentElement?.closest('.x[style*="overflow:hidden"]')
    const r = clip && body.contains(clip) ? box(clip) : box(el)
    // Spacers, transparent hit areas and hidden parts have no edge anyone sees.
    if (r.width === 0 || r.height === 0 || ink(el) === null) continue
    // Every card's lines run through the card's padding, from edge to edge.
    if (el.classList.contains('x') && r.height <= 1.5 && getComputedStyle(el).backgroundColor !== 'rgba(0, 0, 0, 0)') {
      const pad = parseFloat(getComputedStyle(card).paddingLeft)
      if (!near(r.left, b.left - pad) || !near(r.right, b.right + pad)) fault('Linie von Kartenrand zu Kartenrand', `${r.left.toFixed(0)} bis ${r.right.toFixed(0)}, Rand ${(b.left - pad).toFixed(0)} bis ${(b.right + pad).toFixed(0)}`)
      continue
    }
    if (el.querySelector(':scope > .x') !== null && isRule(el.firstElementChild)) continue
    if (r.right > b.right + 0.6 || r.left < b.left - 0.6) fault('Bleibt in der Kartenbreite', `${el.textContent.trim().slice(0, 40)}: ${r.left.toFixed(0)} bis ${r.right.toFixed(0)}, Karte ${b.left.toFixed(0)} bis ${b.right.toFixed(0)}`)
    if (el.classList.contains('t') && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).textOverflow === 'ellipsis') fault('Text in der Karte nicht abgeschnitten', el.textContent.trim().slice(0, 40))
  }
  if (isPreview) return measurePreview(body, fault)
  // Rows: icon column 24 x 20 flush left, text starts at 24 px, every text line 20 px.
  for (const row of body.querySelectorAll(':scope > .x, :scope > .x > .x')) {
    const [first, second] = row.children
    const icon = first?.querySelector(':scope > .svg') ?? (first?.classList.contains('svg') ? first : null)
    if (icon === null || second === undefined) continue
    const ri = box(icon)
    if (!near(ri.width, RULE.icon[0]) || !near(ri.height, RULE.icon[1])) fault('Icon-Spalte 24 × 20 px', `${ri.width} × ${ri.height}`)
    if (!near(ri.left, b.left)) fault('Icon bündig links', `${(ri.left - b.left).toFixed(1)} px eingerückt`)
    if (!near(box(second).left, b.left + RULE.icon[0])) fault('Text beginnt bei 24 px', `${(box(second).left - b.left).toFixed(1)} px`)
    if (!near(ri.top, box(row).top)) fault('Icon oben bündig mit der ersten Zeile', `${(ri.top - box(row).top).toFixed(1)} px`)
  }
  for (const text of body.querySelectorAll('.t')) {
    // Inside a link the text is inline; then the line box of the link counts.
    const h = box(getComputedStyle(text).display === 'inline' ? text.parentElement : text).height
    if (h > 0 && Math.abs(h / RULE.line - Math.round(h / RULE.line)) > 0.03) fault('Zeilenhöhe 20 px', `${text.textContent.trim().slice(0, 30)}: ${h.toFixed(1)} px`)
  }
  // Heading: value left, kind right, at least 16 px apart, both on one line.
  for (const head of body.querySelectorAll('.x[style*="space-between"]')) {
    const [value, kind] = head.children
    if (kind === undefined) continue
    if (box(value).right + RULE.tagGap > box(kind).left + 0.6) fault(`${RULE.tagGap} px zwischen Wert und Art`, `${(box(kind).left - box(value).right).toFixed(1)} px`)
    // The box of the kind stretches with a two-line value, so count the lines of its text instead.
    if (lines(kind) > 1) fault('Art in einer Zeile', kind.textContent.trim())
  }
}

/** The ticket preview is the only card with a heading-size title (15 px); it carries no key of its own. */
function isPreviewBody(body) {
  return [...body.querySelectorAll('.t')].some(t => parseFloat(getComputedStyle(t).fontSize) === SIZES.heading[0])
}

/** Brightness of a computed CSS color on the dark card, 0 to 1, alpha included. */
function brightness(color) {
  const [r, g, b, a = 1] = color.match(/[\d.]+/g).map(Number)
  return ((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255) * a
}

function measurePreview(body, fault) {
  const b = box(body)
  const texts = [...body.querySelectorAll('.t')].filter(t => box(t).height > 0)
  const size = el => parseFloat(getComputedStyle(el).fontSize)
  const weight = el => Number(getComputedStyle(el).fontWeight)

  // Line heights by type size. A link is a button: its line is the 20 px target of the app, whatever its type size.
  for (const link of body.querySelectorAll('a')) {
    // An icon link is clipped to its logo and arrow: there the clip is the target, 16 px like the icons.
    const clip = link.closest('.x[style*="overflow:hidden"]')
    const [target, want] = clip && body.contains(clip) ? [clip, 16] : [link, 20]
    if (!near(box(target).height, want)) fault(`Knopf ${want} px hoch`, `${link.textContent.trim() || 'Icon-Link'}: ${box(target).height.toFixed(1)} px`)
    // The app underlines a link on hover, but not an inline block in it: an icon link's text is one.
    if (clip && body.contains(clip) && [...link.querySelectorAll('.t')].some(t => getComputedStyle(t).display !== 'inline-block')) fault('Icon-Link ohne Unterstreichung', 'Text im Link ist kein Inline-Block (wrap "clip")')
  }
  for (const text of texts) {
    if (text.closest('a')) continue
    const target = getComputedStyle(text).display === 'inline' ? text.parentElement : text
    const line = parseFloat(getComputedStyle(text).lineHeight)
    const h = box(target).height
    if (Math.abs(h / line - Math.round(h / line)) > 0.03) fault(`Zeilenhöhe ${line} px`, `${text.textContent.trim().slice(0, 30)}: ${h.toFixed(1)} px`)
  }

  // Head, title and chips stand in one box, then description, comment and footer.
  const stacked = [...body.children].filter(el => box(el).height > 1.5)
  const groups = [...stacked[0].children, ...stacked.slice(1)].filter(el => box(el).height > 0)
  const isChips = el => el.querySelector(':scope > .svg') !== null && [...el.children].every(c => box(c).height === PREVIEW_RULE.chip)
  for (const group of groups) if (!near(box(group).left, b.left)) fault('Gruppe links bündig', `${(box(group).left - b.left).toFixed(1)} px`)
  // Head: priority, number on the left from the edge, status on the right to the edge.
  const head = groups[0]
  if (head) {
    const parts = [...head.children]
    if (!near(box(parts[0]).left, b.left)) fault('Kopf beginnt links bündig', `${(box(parts[0]).left - b.left).toFixed(1)} px`)
    if (!near(box(parts[parts.length - 1]).right, b.right)) fault('Status endet rechts bündig', `${(b.right - box(parts[parts.length - 1]).right).toFixed(1)} px`)
  }
  // Every row that centers its items: the middles agree to 1 px (icons next to text, avatar next to name).
  for (const row of body.querySelectorAll('.x')) {
    const style = getComputedStyle(row)
    if (style.flexDirection !== 'row' || style.alignItems !== 'center') continue
    const middles = [...row.children].filter(el => box(el).height > 0).map(el => box(el).top + box(el).height / 2)
    if (middles.length > 1 && Math.max(...middles) - Math.min(...middles) > 1.05) fault('Elemente einer Zeile mittig', `${(Math.max(...middles) - Math.min(...middles)).toFixed(1)} px Versatz in „${row.textContent.trim().slice(0, 30)}“`)
  }

  // In the app a hidden Button keeps its height (seen at about 40 px): a button shown on hover needs a fixed clip.
  for (const reveal of body.querySelectorAll('.reveal')) {
    if (!reveal.querySelector('.cardbtn, button')) continue
    const clip = reveal.parentElement
    const style = clip?.getAttribute('style') ?? ''
    if (!/overflow:hidden/.test(style) || !/height:\d/.test(style)) fault('Knopf, der beim Zeigen erscheint, liegt in einem festen Ausschnitt', reveal.textContent.trim() || 'Knopf')
  }
  // Chips 20 px, icons and avatars 16 px, the status label 17 px; chips 4 px apart, rows flush left and 4 px apart.
  for (const svg of body.querySelectorAll('.svg')) {
    const r = box(svg)
    if (r.height <= 1.5) continue
    if (![PREVIEW_RULE.chip, PREVIEW_RULE.avatar, 17].includes(r.height)) fault('Chips 20, Icons 16, Status 17 px hoch', `${svg.querySelector('title')?.textContent ?? ''}: ${r.height} px`)
  }
  const chips = [...body.querySelectorAll('.svg')].filter(s => box(s).height === PREVIEW_RULE.chip)
  const rows = [...new Set(chips.map(s => Math.round(box(s).top)))].sort((x, y) => x - y)
  for (const top of rows) {
    const line = chips.filter(s => Math.round(box(s).top) === top)
    if (!near(box(line[0]).left, b.left)) fault('Chipreihe beginnt links bündig', `${(box(line[0]).left - b.left).toFixed(1)} px`)
    if (box(line[line.length - 1]).right > b.right + 0.6) fault('Chips bleiben in der Karte', `${(box(line[line.length - 1]).right - b.right).toFixed(1)} px zu breit`)
  }

  // Hierarchy: the title is the one largest and boldest text; everything else is smaller and, except names, quieter.
  const title = texts.find(t => size(t) === Math.max(...texts.map(size)))
  if (title) {
    if (texts.filter(t => size(t) === size(title)).length > 1) fault('Nur der Titel in der größten Schrift', texts.filter(t => size(t) === size(title)).map(t => t.textContent.trim().slice(0, 20)).join(', '))
    // Semibold is 580 in the app.
    if (weight(title) < 580) fault('Titel halbfett', `${weight(title)}`)
    if (groups[1] !== title && !groups[1]?.contains(title)) fault('Titel direkt unter dem Kopf', title.textContent.trim().slice(0, 30))
    for (const text of texts) {
      if (text === title) continue
      if (size(text) >= size(title)) fault('Text kleiner als der Titel', `${text.textContent.trim().slice(0, 30)}: ${size(text)} px`)
      const loud = weight(text) >= 600
      if (!loud && brightness(getComputedStyle(text).color) >= brightness(getComputedStyle(title).color) - 0.01 && weight(text) < 500) fault('Fließtext ruhiger als der Titel', text.textContent.trim().slice(0, 30))
    }
  }
  // Order of the groups: head and title, chips, description, comment.
  const kind = g =>
    g === groups[0] ? 'head' : g === title || g.contains(title) ? 'title' : isChips(g) ? 'chips' : g.querySelector('a') ? 'footer' : g.querySelector('.svg') ? 'comment' : 'text'
  const order = groups.map(kind)
  const expected = ['head', 'title', 'chips', 'text', 'comment', 'footer'].filter(k => order.includes(k))
  if (order.join() !== expected.join()) fault('Reihenfolge Kopf, Titel, Chips, Beschreibung, Kommentar, Fußzeile', order.join(', '))
  // Footer: commit on the left from the edge, the buttons on the right to the edge.
  const footer = groups.find(g => kind(g) === 'footer')
  const row = footer
  if (row) {
    // What is seen counts: the frame of an icon link may reach into the card's padding.
    const sides = [...row.children].map(ink).filter(Boolean)
    if (sides.length > 1 && !near(sides[0].left, b.left)) fault('Fußzeile beginnt links bündig', `${(sides[0].left - b.left).toFixed(1)} px`)
    if (sides.length > 0 && !near(sides[sides.length - 1].right, b.right)) fault('Logos enden rechts bündig', `${(b.right - sides[sides.length - 1].right).toFixed(1)} px`)
  }
}

/** Guide lines over a preview for the eye: group edges with the gap, the middle of every centered row, chip outlines. */
function guides(card) {
  const body = card.firstElementChild
  if (!body || !isPreviewBody(body)) return
  card.classList.add('preview')
  const c = box(card)
  const add = (cls, css, text = '') => {
    const el = document.createElement('div')
    el.className = `guide ${cls}`
    Object.assign(el.style, css)
    el.textContent = text
    card.appendChild(el)
  }
  const b = box(body)
  const stacked = [...body.children].filter(el => box(el).height > 1.5)
  const groups = [...(stacked[0]?.children ?? []), ...stacked.slice(1)].filter(el => box(el).height > 0)
  groups.forEach((g, i) => {
    const r = box(g)
    add('edge', { top: `${r.top - c.top}px`, left: `${b.left - c.left}px`, width: `${b.width}px` })
    add('edge', { top: `${r.bottom - c.top}px`, left: `${b.left - c.left}px`, width: `${b.width}px` })
    if (i > 0) add('gap', { top: `${box(groups[i - 1]).bottom - c.top}px`, left: `${b.right - c.left + 3}px`, height: `${r.top - box(groups[i - 1]).bottom}px` }, `${Math.round(r.top - box(groups[i - 1]).bottom)}`)
  })
  for (const row of body.querySelectorAll('.x')) {
    const style = getComputedStyle(row)
    if (style.flexDirection !== 'row' || style.alignItems !== 'center') continue
    const r = box(row)
    add('middle', { top: `${r.top + r.height / 2 - c.top}px`, left: `${r.left - c.left}px`, width: `${r.width}px` })
  }
  for (const svg of body.querySelectorAll('.svg')) {
    const r = box(svg)
    if (r.height !== PREVIEW_RULE.chip) continue
    add('chip', { top: `${r.top - c.top}px`, left: `${r.left - c.left}px`, width: `${r.width}px`, height: `${r.height}px` })
  }
}

function measureBand(band, where, out) {
  const fault = (rule, seen) => out.push({ ...where, anchor: '', rule, seen })
  const r = box(band)
  if (!near(r.height, RULE.bandHeight)) fault('Band 40 px hoch', `${r.height} px`)
  const host = band.querySelector('.host')
  // What is seen counts; the invisible frame of a button reaches 1.5 px further.
  const seen = ink(host.querySelector(':scope > .x'))
  if (seen !== null && (seen.right > box(host).right + 0.6 || seen.left < box(host).left - 0.6)) fault('Band läuft nicht über', `${seen.left.toFixed(1)} bis ${seen.right.toFixed(1)}, Platz ${box(host).left.toFixed(1)} bis ${box(host).right.toFixed(1)}`)
  if (seen !== null && shown[Number(band.dataset.i)] && host.querySelector('[data-k="flow"]') && !near(seen.right, box(host).right)) fault('Band endet rechts bündig', `${(box(host).right - seen.right).toFixed(1)} px`)
  const middle = r.top + r.height / 2
  for (const icon of host.querySelectorAll('.svg')) {
    if (icon.closest('.card')) continue
    const ri = box(icon)
    // Spacers of 1 px height carry no content.
    if (ri.height > 2 && Math.abs(ri.top + ri.height / 2 - middle) > 1.1) fault('Icons auf der Mittellinie', `${icon.querySelector('title')?.textContent ?? 'Icon'}: ${(ri.top + ri.height / 2 - middle).toFixed(1)} px`)
  }
  for (const anchor of host.querySelectorAll('.x[data-k]')) {
    if (anchor.dataset.k.endsWith('-card') && anchor.querySelector(':scope > .card') === null) fault('Jedes Element hat eine Karte', anchor.dataset.k)
  }
  // The desktop app lifts a card only when its own anchor is pointed at. Revealed by a hover group, it never shows (SHIP-17).
  for (const card of host.querySelectorAll('.card[data-scope]')) fault('Karte öffnet über ihren Anker, nicht über eine Hover-Gruppe', card.parentElement.dataset.k ?? '')
  // The same card on two anchors fades out at one while it fades in at the other: two cards at once (SHIP-17).
  const bodies = new Map()
  for (const card of host.querySelectorAll('.card')) {
    const anchor = card.parentElement.dataset.k ?? ''
    if (bodies.has(card.innerHTML)) fault('Jede Karte nur einmal im Band', `${bodies.get(card.innerHTML)} und ${anchor}`)
    else bodies.set(card.innerHTML, anchor)
  }
}

/** Two faces with different widths: a distance that moves with the font is a fault too. */
const FACES = ['"Segoe UI", system-ui, sans-serif', 'Arial, sans-serif']

window.check = () => {
  const out = []
  const cards = []
  const gaps = []
  for (const face of [...FACES].reverse()) {
    document.documentElement.style.setProperty('--face', face)
    for (const el of document.querySelectorAll('[data-o]')) {
      const one = others[Number(el.dataset.o)]
      const where = { case: `${one.name}, ${one.label}`, width: one.bodyColumns, surface: one.surface, anchor: '' }
      const root = el.firstElementChild
      if (root === null) continue
      // VS Code only counts across in characters of its font: up to 1 px is the font.
      measureSpace(root, where, out, gaps, one.surface === 'vscode' ? 1 : 0.6)
      if (one.label !== 'Leiste') measureSections(root, where, out)
    }
    for (const band of document.querySelectorAll('.band')) {
      const one = shown[Number(band.dataset.i)]
      const where = { case: one.name, width: one.bodyColumns, surface: 'desktop' }
      measureSpace(band.querySelector('.host > .x'), { ...where, anchor: 'Leiste' }, out, gaps)
      for (const card of band.querySelectorAll('.card')) {
        open(card)
        measureSpace(card.firstElementChild, { ...where, anchor: card.parentElement.dataset.k ?? '' }, out, gaps)
        card.classList.remove('open')
      }
    }
  }
  measureBadges(out)
  window.gaps = gaps
  for (const band of document.querySelectorAll('.band')) {
    const one = shown[Number(band.dataset.i)]
    const where = { case: one.name, width: one.bodyColumns }
    measureBand(band, where, out)
    for (const card of band.querySelectorAll('.card')) {
      const anchor = card.parentElement.dataset.k ?? ''
      open(card)
      measureCard(card, { ...where, anchor }, out)
      card.classList.remove('open')
      cards.push({ key: `${anchor}|${card.innerHTML}`, label: `${one.name} · ${anchor.replace(/-card$/, '')}`, html: card.innerHTML })
    }
  }
  // Gallery: every different card once, with the grid on top.
  const seen = new Set()
  document.getElementById('cards').innerHTML = cards
    .filter(c => !seen.has(c.key) && seen.add(c.key))
    .map(c => `<figure><figcaption>${esc(c.label)}</figcaption><div class="card open static">${c.html}<div class="cg"></div></div></figure>`)
    .join('')
  document.querySelectorAll('#cards .card').forEach(guides)
  return out
}

/** Only the cards of the given anchors, for a review: without the grid, or with it. Returns how many. */
window.focus = (anchors, grid) => {
  const keys = anchors.split('|')
  const picked = [...document.querySelectorAll('#cards figure')].filter(f => keys.some(k => f.querySelector('figcaption').textContent.endsWith(` · ${k}`)))
  const host = document.getElementById('focus')
  host.innerHTML = picked.map(f => f.outerHTML).join('')
  // The gallery cards already carry their guides; the clean view drops them with the grid. The grid view shows the
  // pointed-at state: hover colors applied, revealed parts visible.
  if (!grid) host.querySelectorAll('.cg, .guide').forEach(g => g.remove())
  else {
    host.querySelectorAll('[data-hover]').forEach(t => (t.style.color = t.dataset.hover))
    host.querySelectorAll('.reveal').forEach(r => (r.style.display = 'flex'))
    host.querySelectorAll('[data-hoverbg]').forEach(f => (f.style.background = f.dataset.hoverbg))
  }
  return picked.length
}

/** For a look by hand: ?show=Ticket voll|title shows that card in the bands. */
const want = new URLSearchParams(location.search).get('show')
if (want) {
  const [name, key] = want.split('|')
  document.querySelectorAll('.band').forEach(band => {
    if (!shown[Number(band.dataset.i)].name.includes(name)) return
    band.querySelectorAll('.card').forEach(card => {
      if ((card.parentElement.dataset.k ?? '').startsWith(key)) open(card)
    })
  })
}
