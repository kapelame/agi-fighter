// Side view on the 186 px gameplay grid. Preserve the old projectile width
// and use one cached cel per wheel phase for both the arena and the KO.
type Pixels = {
  box: (color: string, x: number, y: number, w?: number, h?: number) => void
  line: (color: string, x: number, y: number, x2: number, y2: number, size?: number) => void
  oval: (color: string, x: number, y: number, rx: number, ry?: number) => void
  poly: (color: string, ...points: number[]) => void
}

export function paintSU7({ box, line, oval, poly }: Pixels, frame: number) {
  const black = '#080e21', trim = '#162540', blue = '#164879', teal = '#037697'
  const pearl = '#11bfcb', sky = '#42e4e9', mint = '#a3fffa', white = '#f2ffff'
  const silver = '#99b6c8', bright = '#def6ff'

  // Black diffuser, door sill, then the uninterrupted fastback silhouette.
  poly(black, 3,38, 177,38, 183,53, 159,56, 26,57, 9,54, 3,51)
  poly(blue, 2,42, 4,33, 8,30, 6,24, 15,23, 33,18, 51,12, 69,9, 82,8,
    97,8, 110,10, 120,14, 135,23, 157,25, 170,28, 180,34, 183,38,
    182,50, 184,53, 173,54, 149,51, 60,53, 21,53, 6,50)
  poly(teal, 4,38, 9,30, 8,25, 20,23, 54,12, 78,9, 98,9, 115,13, 134,24,
    158,26, 171,29, 181,36, 180,46, 166,49, 125,50, 60,50, 18,48, 3,45)
  poly(pearl, 7,29, 12,25, 34,19, 55,13, 75,10, 100,10, 114,13, 132,24,
    157,26, 173,30, 181,36, 180,41, 145,36, 112,39, 96,38, 59,35, 25,38, 7,40)
  // Sky reflections on the haunches, shoulder and concave lower doors.
  poly(sky, 8,26, 25,23, 47,22, 81,25, 112,27, 154,26, 167,29, 125,29, 79,28, 41,26, 19,28)
  poly('#55eef2', 51,30, 93,31, 125,31, 121,33, 83,32, 71,34)
  poly('#049bab', 40,30, 58,31, 74,36, 97,39, 126,38, 132,34, 148,30,
    154,39, 126,47, 63,47, 58,37)
  poly('#0ab2bc', 64,44, 78,39, 97,39, 127,37, 119,42, 103,44)
  poly('#56e4ea', 103,39, 125,38, 117,41, 103,43, 84,44)
  poly(teal, 49,45, 78,47, 123,45, 134,42, 137,50, 50,51)
  poly(black, 49,51, 85,49, 124,50, 141,52, 134,55, 49,55)
  line('#41768b', 55,52, 93,51)
  line('#345270', 94,51, 129,52)
  box('#0e1a32', 53,54, 85,2)
  line(mint, 133,24, 153,25)
  line(mint, 153,25, 166,27)
  line(white, 167,28, 175,31)

  // Black glass roof and the arcing window opening, tapering into the C pillar.
  poly(trim, 20,23, 46,15, 64,11, 78,9, 94,9, 111,11, 120,15, 134,24, 111,24,
    83,24, 50,22, 39,20, 31,22)
  poly('#267182', 20,23, 45,16, 67,12, 53,16, 36,22)
  poly(pearl, 29,23, 48,16, 64,12, 80,10, 98,10, 112,12, 119,15, 132,24,
    62,26, 38,23)
  poly(black, 38,20, 52,15, 70,12, 87,11, 103,12, 117,15, 130,24,
    100,24, 61,23, 42,22)
  poly('#0d2038', 43,20, 60,15, 79,13, 84,13, 83,22, 59,22, 43,21)
  poly('#243c58', 90,13, 106,14, 115,16, 126,23, 92,23)
  poly('#385d76', 95,14, 108,15, 115,17, 123,22, 107,22)
  poly('#517a8e', 107,15, 114,17, 121,22, 117,22)
  line('#334968', 62,15, 57,21)
  line('#46617a', 86,13, 88,22)
  line(mint, 46,16, 70,10)
  line(mint, 70,10, 86,8)
  line(sky, 87,8, 100,9)
  line(mint, 110,12, 119,15)
  line(white, 119,15, 130,23)
  poly(trim, 98,9, 99,7, 103,7, 105,10)
  box('#526979', 100,7, 3)
  // Body seams, flush handles, mirror stalk and vent behind the front wheel.
  line(teal, 44,23, 57,35)
  line(teal, 57,35, 62,47)
  line(teal, 87,24, 86,36)
  line(blue, 86,36, 86,48)
  line(teal, 128,25, 128,39)
  line(blue, 128,39, 126,49)
  for (const [x,y] of [[51,27], [90,29]]) {
    line(teal, x,y, x+7,y)
    box(blue, x+1,y+1, 6)
    box(mint, x+1,y+2, 6)
  }
  poly(black, 111,21, 114,19, 118,19, 120,21, 118,23, 124,24, 118,25, 113,24)
  box('#12697c', 113,20, 5,2)
  box(sky, 114,20, 3)
  poly(black, 129,32, 139,32, 136,35, 130,35)
  box('#43677e', 130,33, 6)
  line(mint, 129,31, 138,31)

  // Halo tail light and bumper air curtain.
  poly(black, 5,28, 12,29, 18,31, 14,33, 4,32)
  line('#ff2056', 6,29, 15,31)
  line('#ff4166', 5,31, 13,32)
  box('#ffccc1', 6,30, 5)
  line(mint, 7,24, 19,23)
  poly(trim, 5,44, 9,38, 13,37, 11,42, 7,46)
  line(sky, 13,37, 10,43)
  box('#ef294e', 4,48, 8)
  line(black, 3,50, 13,53, 2)

  // Water-drop headlamp. Keep a dark rim and separated LED strokes even
  // against a white impact flash. The vertical intake sits below the lamp.
  poly(black, 165,32, 168,31, 175,33, 182,37, 179,39, 170,39, 167,37)
  poly('#285673', 167,32, 173,33, 179,36, 170,37)
  line(white, 168,32, 173,34)
  line(white, 173,34, 180,37)
  line(mint, 169,36, 178,37)
  line(white, 170,38, 176,38)
  box(white, 170,33, 3,2)
  line(mint, 168,39, 179,40)
  poly(trim, 168,41, 172,40, 170,48, 167,45)
  line('#34cadf', 173,41, 171,47)
  poly(black, 182,41, 182,51, 178,51)
  poly(black, 164,52, 177,52, 184,51, 184,53, 163,55)
  line('#6bcddd', 175,52, 181,52)

  // Fixed red calipers behind five turning machined spokes. One loop spans
  // exactly one spoke pitch so the cached 8-frame cycle has no hitch.
  for (const x of [37, 149]) {
    const y = 48
    oval(teal, x, y - 1, 17, 16)
    oval(black, x, y, 16)
    oval('#273146', x, y, 14)
    oval(black, x, y + 1, 13)
    oval(silver, x, y, 12)
    oval(trim, x, y, 11)
    oval('#536174', x, y, 9)
    oval(trim, x, y, 7)
    box('#ef3248', x - 9, y - 3, 4, 8)
    box('#ff7953', x - 9, y - 2, 2, 4)
    for (let j = 0; j < 5; j++) {
      const a = (j + frame / 8) * Math.PI * 2 / 5
      const dx = Math.round(11 * Math.cos(a)), dy = Math.round(11 * Math.sin(a))
      line(black, x, y, x + dx, y + dy, 3)
      line(silver, x - 1, y - 1, x + dx - 1, y + dy - 1, 3)
      line(bright, x, y - 1, x + dx, y + dy - 1)
    }
    oval(black, x, y, 4)
    oval(silver, x, y, 3)
    oval(trim, x, y, 2)
    box(bright, x - 1, y - 1, 2)
    line(sky, x - 9, y - 15, x, y - 17)
    line(mint, x, y - 17, x + 7, y - 16)
  }
}
