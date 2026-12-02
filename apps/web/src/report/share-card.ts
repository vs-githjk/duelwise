import { PRODUCT, type GameId, type Level } from '@duelwise/core/src/product'
import { AVATAR_SVG } from '../personas/avatar-svg'
import { personaFor } from '../personas'
import { LEVEL_LABEL } from '../lib/level-info'
import { LOGO_MARK_INNER, LOGO_MARK_VIEWBOX } from './logo-mark'

export interface CardInput {
  game: GameId
  level: Level
  outcome: 'win' | 'loss' | 'draw'
  moves: number
  /** Real-time games: rounds won by the player and by the AI, printed instead of a move count. */
  rounds?: { you: number; ai: number }
  /** Public link printed on the card, without a scheme. */
  link: string
}

export const CARD_WIDTH = 1200
export const CARD_HEIGHT = 630

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Splits a headline into at most two lines of about `max` characters, on spaces. */
export function wrapHeadline(text: string, max = 17): string[] {
  const words = text.split(' ')
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > max && lines.length === 0) {
      lines.push(cur)
      cur = w
    } else cur = cur ? cur + ' ' + w : w
  }
  lines.push(cur)
  return lines
}

/** Widest permalink line that fits left of the portrait panel, in pixels, and the mono glyph width at 24 px. */
const LINK_MAX_PX = 660
const LINK_FONT = 24
const LINK_GLYPH = LINK_FONT * 0.6

/**
 * The permalink as one to three lines that fit the left half of the card. It breaks after a slash when
 * the whole link is too wide; a single piece still too wide is squeezed to fit with an exact text length.
 */
export function linkLines(link: string): Array<{ text: string; squeeze: number | null }> {
  const maxChars = Math.floor(LINK_MAX_PX / LINK_GLYPH)
  const pieces = link.split(/(?<=\/)/)
  const lines: string[] = []
  let cur = ''
  for (const p of pieces) {
    if (cur && cur.length + p.length > maxChars) {
      lines.push(cur)
      cur = p
    } else cur += p
  }
  if (cur) lines.push(cur)
  return lines.map((text) => ({ text, squeeze: text.length > maxChars ? LINK_MAX_PX : null }))
}

export function cardHeadline(input: Pick<CardInput, 'game' | 'outcome' | 'level'>): string {
  const name = personaFor(input.level).name
  const game = PRODUCT.games[input.game].displayName
  if (input.outcome === 'win') return `I beat ${name} at ${game}.`
  if (input.outcome === 'loss') return `${name} got me at ${game}.`
  return `${name} and I drew at ${game}.`
}

/** The clubhouse colours the card is drawn in: the values of the --club-* tokens (clubhouse.css), since a standalone SVG cannot read them. */
const C = {
  wall: '#fdf1e5',
  wainscotHi: '#dcb173',
  wainscot: '#d2a365',
  panelLine: '#b98a52',
  woodMid: '#9a683f',
  woodDeep: '#8a5a35',
  woodDark: '#754a2a',
  paper: '#fffaf2',
  brassHi: '#f8dcae',
  brassMid: '#e6b673',
  brass: '#d9a05b',
  brassInk: '#4a2f12',
  ink: '#1f1a17',
  muted: '#6b5f57',
  rail: '#3b2a1f',
}

/**
 * The 1200 by 630 share card as a standalone SVG, in the clubhouse: the wall and its wainscot, the real logo, a headline that names
 * the persona, one honest line, the opponent's portrait in a wood frame with a brass name plate, and the link on a brass plate.
 * It is built from the public parts of a report only, so it carries no rating, no name and no ids.
 */
export function shareCardSvg(input: CardInput): string {
  const persona = personaFor(input.level)
  const lines = wrapHeadline(cardHeadline(input))
  const detail = input.rounds && input.game === 'puck' ? `, ${input.rounds.you} to ${input.rounds.ai}` : input.rounds ? `, rounds ${input.rounds.you} to ${input.rounds.ai}, ${input.moves} recorded inputs` : input.moves > 0 ? `, ${input.moves} ${input.game === 'fleet' ? (input.moves === 1 ? 'shot' : 'shots') : input.game === 'penalty' ? (input.moves === 1 ? 'kick' : 'kicks') : input.moves === 1 ? 'move' : 'moves'}` : ''
  const sub = `${LEVEL_LABEL[input.level]} level${detail}.`
  const avatar = (AVATAR_SVG[persona.avatar] ?? '').replace(/<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<!--[\s\S]*?-->/g, '')
  const headline = lines.map((l, i) => `<tspan x="72" dy="${i === 0 ? 0 : 84}">${esc(l)}</tspan>`).join('')
  const linkRows = linkLines(input.link)
  const plateH = linkRows.length * 32 + 22
  const plateY = 606 - plateH
  const firstY = plateY + 39
  const widest = Math.max(...linkRows.map((l) => (l.squeeze ?? l.text.length * LINK_GLYPH)))
  const linkText = linkRows
    .map(
      (l, i) =>
        `<text data-part="linktext" x="94" y="${firstY + i * 32}" font-family="Menlo, Consolas, monospace" font-size="${LINK_FONT}" fill="${C.brassInk}"${l.squeeze ? ` textLength="${l.squeeze}" lengthAdjust="spacingAndGlyphs"` : ''}>${esc(l.text)}</text>`,
    )
    .join('\n')
  const panels = Array.from({ length: 8 }, (_, i) => `<rect x="${24 + i * 150}" y="548" width="1.5" height="82" fill="${C.panelLine}" opacity="0.55"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" viewBox="0 0 ${CARD_WIDTH} ${CARD_HEIGHT}" role="img" aria-label="${esc(cardHeadline(input))}">
<defs>
<linearGradient id="wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.woodMid}"/><stop offset="0.4" stop-color="${C.woodDeep}"/><stop offset="1" stop-color="${C.woodDark}"/></linearGradient>
<linearGradient id="brass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.brassHi}"/><stop offset="0.46" stop-color="${C.brassMid}"/><stop offset="1" stop-color="${C.brass}"/></linearGradient>
<linearGradient id="skirt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.wainscotHi}"/><stop offset="1" stop-color="${C.wainscot}"/></linearGradient>
</defs>
<rect data-part="wall" width="${CARD_WIDTH}" height="${CARD_HEIGHT}" fill="${C.wall}"/>
<rect data-part="wainscot" y="540" width="${CARD_WIDTH}" height="90" fill="url(#skirt)"/>
<rect y="540" width="${CARD_WIDTH}" height="2" fill="${C.paper}" opacity="0.7"/><rect y="542" width="${CARD_WIDTH}" height="1.5" fill="${C.panelLine}" opacity="0.7"/>${panels}
<svg data-part="logo" x="60" y="52" width="60" height="60" viewBox="${LOGO_MARK_VIEWBOX}">${LOGO_MARK_INNER}</svg>
<text x="130" y="96" font-family="Georgia, serif" font-size="36" fill="${C.ink}">${esc(PRODUCT.name)}</text>
<text x="72" y="${lines.length > 1 ? 250 : 290}" font-family="Georgia, serif" font-size="76" fill="${C.ink}">${headline}</text>
<text x="72" y="${lines.length > 1 ? 400 : 356}" font-family="Helvetica, Arial, sans-serif" font-size="30" fill="${C.muted}"${sub.length > 40 ? ' textLength="650" lengthAdjust="spacingAndGlyphs"' : ''}>${esc(sub)}</text>
<rect data-part="linkplate" x="72" y="${plateY}" width="${Math.min(LINK_MAX_PX + 44, Math.ceil(widest) + 44)}" height="${plateH}" rx="10" fill="url(#brass)" stroke="${C.woodDeep}" stroke-opacity="0.45" stroke-width="1.5"/>
${linkText}
<rect x="786" y="70" width="352" height="352" rx="24" fill="${C.rail}" opacity="0.18" transform="translate(0 10)"/>
<rect data-part="frame" x="786" y="64" width="352" height="352" rx="24" fill="url(#wood)" stroke="${C.rail}" stroke-opacity="0.5" stroke-width="2"/>
<rect x="806" y="84" width="312" height="312" rx="12" fill="${C.paper}" stroke="${C.rail}" stroke-opacity="0.35" stroke-width="2"/>
<svg x="822" y="100" width="280" height="280" viewBox="0 0 160 160">${avatar}</svg>
<rect data-part="nameplate" x="872" y="392" width="180" height="50" rx="9" fill="url(#brass)" stroke="${C.woodDeep}" stroke-opacity="0.5" stroke-width="1.5"/>
<circle cx="884" cy="417" r="3" fill="${C.woodDeep}"/><circle cx="1040" cy="417" r="3" fill="${C.woodDeep}"/>
<text x="962" y="428" text-anchor="middle" font-family="Georgia, serif" font-size="30" fill="${C.brassInk}">${esc(persona.name)}</text>
</svg>`
}

/** The link-preview image for a report: the PNG render of the card (og:image and twitter:image). */
export function cardImageUrl(origin: string, id: string): string {
  return `${origin.replace(/\/$/, '')}/report-card/${id}.png`
}
