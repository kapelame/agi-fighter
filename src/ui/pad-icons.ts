// Small, self-contained shapes. The button supplies the accent via currentColor.
const outline = '#0c1538'
const white = '#fffdf4'
const face = (d: string, fill = white, width = 2.4) =>
  `<path d="${d}" fill="${fill}" stroke="${outline}" stroke-width="${width}"/>`
const stripe = (d: string, fill = 'currentColor') => `<path d="${d}" fill="${fill}"/>`

const fist =
  face('M9 20H31V24L28 29V36H12V29L9 26Z') +
  face('M11 29H29V36H11Z', 'currentColor') +
  stripe('M14 30H18V34H14Z', white) +
  face('M5 10L8 7H13L15 5H20L22 7H27L29 9H33L35 11V20L32 23H22L18 20H8L5 17Z') +
  stripe('M6 15H34V20L32 22H23L18 19H9L6 16Z') +
  face('M13 8V17M21 7V19M28 10V20', 'none', 2.1) +
  face('M10 27L6 23V18L9 15H16L22 19V22L19 24L14 21', white)
const boot =
  face('M7 5H22V16L28 21L35 23L37 26V32L35 34H4V26L7 20Z') +
  stripe('M8 7H13V20L9 26H5L8 20Z') +
  face('M6 4H23V11H6Z', 'currentColor') +
  stripe('M10 5H14V9H10Z', white) +
  face('M22 15L16 17M25 19L19 21M28 22L23 25', 'none', 2.2) +
  face('M4 27H13L17 29H37V33L35 35H4Z', 'currentColor')
const streaks = face('M1 11L16 7L12 14H1ZM2 23L16 19L12 26H2Z', 'currentColor', 1.6)
const pose = (transform: string, content: string) => `<g transform="${transform}">${content}</g>`
const glyphs: Record<string, string> = {
  KeyJ: pose('rotate(13 20 20)', fist),
  KeyK: streaks + pose('translate(7 2) scale(.89) rotate(65 20 20)', fist),
  KeyN: pose('translate(0 1) scale(.95) rotate(-15 20 20)', boot),
  KeyM: streaks + pose('translate(8 3) scale(.81) rotate(-52 20 20)', boot),
  Space:
    face('M3 19L19 3H21L37 19H27V27H13V19Z') +
    stripe('M16 16L20 12L24 16V24H16Z') +
    face('M6 35L20 25L34 35L31 38L20 32L9 38Z', 'currentColor', 2),
  KeyQ:
    face('M4 8L20 3L36 8V19L33 27L27 33L20 37L13 33L7 27L4 19Z') +
    face('M10 12L20 9L30 12V20L27 25L20 31L13 25L10 20Z', 'currentColor', 2) +
    face('M12 21L20 14L28 21V26L20 21L12 26Z', white, 1.8),
  KeyE:
    face('M4 8L20 3L36 8V19L33 27L27 33L20 37L13 33L7 27L4 19Z') +
    face('M10 12L20 9L30 12V20L27 25L20 31L13 25L10 20Z', 'currentColor', 2) +
    face('M12 15L20 20L28 15V21L20 27L12 21Z', white, 1.8),
}

export function padIcon(code: string): string {
  return `<svg aria-hidden="true" focusable="false" viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" stroke-linejoin="round" stroke-linecap="square">${glyphs[code] ?? ''}</svg>`
}
