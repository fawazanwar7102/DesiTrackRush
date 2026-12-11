/*
 * ADDING A CHARACTER
 *  1. Drop a PNG into characters/
 *  2. Add one object to the array below. Nothing else needs to change.
 *
 * free:     unlocked forever (keep exactly one: it is the fallback character)
 * isPolice: playing it flips the chase, so every non-police character chases it
 * holes:    optional [x, y] points (0..1 of the PNG) inside white gaps that do not
 *           touch the image edge, e.g. between an arm and the body
 * model:    colours and props of the 3D runner
 *           top: 'suit' | 'plaid' | 'tee' | 'hoodie' | 'uniform'
 *           hair: 'quiff' | 'curly' | 'side' | 'messy' | 'short'
 *           prop: 'mic' | 'chessboard' | 'lotus' | 'lathi' | 'none'
 *           extras: 'beard' | 'mustache' | 'shades' | 'headphones'
 */
window.CHARACTERS = [
  {
    id: 'biceps', name: 'Biceps Runner', image: 'characters/Biceps.png', free: true,
    tagline: 'Suit up. Mic on. Run.',
    holes: [[0.349, 0.451], [0.647, 0.398]],
    model: { skin: 0xe0a47a, hair: 'quiff', hairColor: 0x1d1410, top: 'suit', topColor: 0x1b2347,
      shirtColor: 0x9fc8f0, pants: 0x1b2347, shoes: 0x1b2f66, prop: 'mic', extras: [] }
  },
  {
    id: 'samay', name: 'Samay Runner', image: 'characters/Samay.png',
    tagline: 'Always two moves ahead.',
    model: { skin: 0xd99a6c, hair: 'curly', hairColor: 0x1a120d, top: 'plaid', topColor: 0xc0222b,
      shirtColor: 0x151515, pants: 0x34353a, shoes: 0xc9202c, prop: 'chessboard', extras: ['beard'] }
  },
  {
    id: 'dhruv', name: 'Dhruv Runner', image: 'characters/Dhruv.png',
    tagline: 'Namakar Dosto!',
    holes: [[0.650, 0.415]],
    model: { skin: 0xdb9d70, hair: 'side', hairColor: 0x3a2314, top: 'tee', topColor: 0x1a2145,
      shirtColor: 0x1a2145, pants: 0x3567a8, shoes: 0x1f55c4, prop: 'lotus', shirtText: ['Namakar', 'Dosto'], extras: [] }
  },
  {
    id: 'carry', name: 'Carry Runner', image: 'characters/Carry.png',
    tagline: 'Too cool to get caught.',
    holes: [[0.571, 0.197], [0.598, 0.163]],
    model: { skin: 0xd7976a, hair: 'messy', hairColor: 0x120d0b, top: 'hoodie', topColor: 0x171d38,
      shirtColor: 0x101012, pants: 0x34619c, shoes: 0x1b5ed0, prop: 'none', extras: ['beard', 'shades', 'headphones'] }
  },
  {
    id: 'gaitonde', name: 'Gaitonde Runner', image: 'characters/Gaitonde.png', isPolice: true,
    tagline: 'The hunter becomes the hunted.',
    model: { skin: 0xc07f52, hair: 'short', hairColor: 0x140e0a, top: 'uniform', topColor: 0xc9a15f,
      shirtColor: 0xc9a15f, pants: 0xc2995a, shoes: 0x5a2f16, prop: 'lathi', extras: ['mustache'] }
  }
];
