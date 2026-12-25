/** The rounds on show, the newest first. `cuts` are the closer views of a picture, as left, top and width in parts of it. */
export const rounds = [
  {
    name: 'tableware',
    words: 'Handmade tableware in a quiet room, in daylight',
    time: '14:12',
    chosen: 2,
    pictures: [
      { src: '/demo/scenes/dining-bowls-oak-4x3.webp', alt: 'White and wooden bowls stacked on plates on a wooden table', cuts: [[.08, .5, .42], [.46, .5, .42], [0, .38, .6], [.36, .4, .6]] },
      { src: '/demo/scenes/still-ceramic-linen-4x3.webp', alt: 'Pale ceramic rings, a gray pot and dried berries on a linen cloth', cuts: [[.2, .02, .5], [.42, .36, .52], [.24, .2, .6], [.6, 0, .4]] },
      { src: '/demo/scenes/still-stoneware-bottle-4x3.webp', alt: 'A white stoneware bottle and two cups in front of a dark wall', cuts: [[.42, .2, .5], [.45, .48, .44], [.3, .1, .62], [.44, .1, .36]] },
      { src: '/demo/scenes/kitchen-oak-table-4x3.webp', alt: 'A round oak table with a few dishes in a kitchen with dark cupboards', cuts: [[.08, .55, .45], [0, .42, .55], [.28, .35, .5], [.1, .3, .65]] },
    ],
  },
  {
    name: 'room',
    words: 'A calm room with light from a window',
    time: '14:05',
    pictures: [
      { src: '/demo/scenes/interior-sunlit-wall-4x3.webp', alt: 'Light from a window across a pale plaster wall', cuts: [[.1, .05, .5], [.3, .2, .6], [.05, .3, .6], [.4, .1, .55]] },
      { src: '/demo/scenes/interior-desk-window-4x3.webp', alt: 'A wooden desk with a pleated lamp and a screen, the light of a window on the wall behind it', cuts: [[.38, .36, .45], [.34, .4, .6], [.3, .28, .5], [.55, .1, .45]] },
      { src: '/demo/scenes/interior-linen-armchair-4x3.webp', alt: 'An armchair of bent wood with a patterned cushion, in front of white curtains', cuts: [[.4, .35, .5], [.5, .3, .5], [.1, .35, .6], [.3, .2, .65]] },
      { src: '/demo/scenes/wallpaper-window-light-4x3.webp', alt: 'A patch of window light on a beige wall, with the shadow of a branch', cuts: [[.45, .1, .45], [.35, .15, .6], [.5, .2, .45], [.4, .05, .55]] },
    ],
  },
]

/** The cuts of a picture that is a cut itself. */
export const closer = [[.1, .1, .7], [.25, .2, .7], [0, .3, .7], [.3, 0, .7]]

/** What a new prompt shows on this page. */
export const standIns = [
  { src: '/demo/scenes/wallpaper-dawn-silk-4x3.webp', alt: 'Folds of ivory silk' },
  { src: '/demo/scenes/wallpaper-dusk-folds-4x3.webp', alt: 'Black folds with edges of bronze' },
  { src: '/demo/scenes/wallpaper-night-tide-4x3.webp', alt: 'Dark blue folds like water at night' },
  { src: '/demo/scenes/wallpaper-stone-mist-4x3.webp', alt: 'Folds of pale gray' },
]
