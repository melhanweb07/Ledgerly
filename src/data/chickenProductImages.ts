export type ChickenProductImage = {
  name: string
  category: string
  keywords: readonly string[]
  url: string
  sourceName: string
  imageTitle: string
  isReferenceImage: true
  attribution: {
    title: string
    creator: string
    sourceUrl: string
    license: string
    licenseUrl: string
  }
}

const chickenReferenceImages = {
  whole: {
    url: '/images/chicken/raw-chicken-assorted-cuts.jpg',
    sourceName: 'Raw chicken assorted cuts',
    attribution: {
      title: 'Raw chicken',
      creator: 'Bhaskaranaidu',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Raw_chicken.jpg',
      license: 'CC BY-SA 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    },
  },
  parts: {
    url: '/images/chicken/fresh-raw-chicken-parts.jpg',
    sourceName: 'Fresh raw chicken parts',
    attribution: {
      title: 'Fresh Raw Chicken Parts on Display',
      creator: 'PAULIX04',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Fresh_Raw_Chicken_Parts_on_Display.jpg',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    },
  },
  boneless: {
    url: '/images/chicken/raw-chicken-breast.jpg',
    sourceName: 'Raw chicken breast',
    attribution: {
      title: 'Raw chicken slices',
      creator: 'kakyusei',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Raw_chicken_slices.jpg',
      license: 'CC0',
      licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    },
  },
  keema: {
    url: '/images/chicken/raw-chicken-assorted-cuts.jpg',
    sourceName: 'Raw chicken assorted cuts',
    attribution: {
      title: 'Raw chicken',
      creator: 'Bhaskaranaidu',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Raw_chicken.jpg',
      license: 'CC BY-SA 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    },
  },
  organs: {
    url: '/images/chicken/raw-chicken-assorted-cuts.jpg',
    sourceName: 'Raw chicken assorted cuts',
    attribution: {
      title: 'Raw chicken',
      creator: 'Bhaskaranaidu',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Raw_chicken.jpg',
      license: 'CC BY-SA 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    },
  },
  skinBones: {
    url: '/images/chicken/raw-chicken-assorted-cuts.jpg',
    sourceName: 'Raw chicken assorted cuts',
    attribution: {
      title: 'Raw chicken',
      creator: 'Bhaskaranaidu',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Raw_chicken.jpg',
      license: 'CC BY-SA 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    },
  },
  special: {
    url: '/images/chicken/fresh-raw-chicken-parts.jpg',
    sourceName: 'Fresh raw chicken parts',
    attribution: {
      title: 'Fresh Raw Chicken Parts on Display',
      creator: 'PAULIX04',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Fresh_Raw_Chicken_Parts_on_Display.jpg',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    },
  },
  country: {
    url: '/images/chicken/fresh-raw-chicken-parts.jpg',
    sourceName: 'Fresh raw chicken parts',
    attribution: {
      title: 'Fresh Raw Chicken Parts on Display',
      creator: 'PAULIX04',
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:Fresh_Raw_Chicken_Parts_on_Display.jpg',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    },
  },
} as const

const addProducts = (
  category: string,
  names: readonly string[],
  image: (typeof chickenReferenceImages)[keyof typeof chickenReferenceImages],
): ChickenProductImage[] => names.map((name) => ({
  name,
  category,
  keywords: [name.toLowerCase(), 'chicken'],
  url: image.url,
  sourceName: image.sourceName,
  imageTitle: image.attribution.title,
  isReferenceImage: true,
  attribution: image.attribution,
}))

export const chickenProductImages: readonly ChickenProductImage[] = [
  ...addProducts('Whole Chicken', [
    'Whole Chicken With Skin',
    'Whole Chicken Without Skin',
    'Whole Broiler Chicken',
    'Whole Country Chicken (Nattu Kozhi)',
    'Whole Chicken Cut into Pieces',
  ], chickenReferenceImages.whole),
  ...addProducts('Chicken Body Parts', [
    'Chicken Breast',
    'Chicken Leg',
    'Chicken Thigh',
    'Chicken Drumstick',
    'Chicken Wings',
    'Chicken Neck',
    'Chicken Head',
    'Chicken Feet',
    'Chicken Back',
    'Chicken Rib',
    'Chicken Chest',
    'Chicken Tail',
  ], chickenReferenceImages.parts),
  ...addProducts('Boneless Chicken', [
    'Boneless Chicken Breast',
    'Boneless Chicken Thigh',
    'Boneless Chicken Leg',
    'Boneless Chicken Cubes',
    'Boneless Chicken Strips',
    'Boneless Chicken Slices',
    'Boneless Chicken Mince',
  ], chickenReferenceImages.boneless),
  ...addProducts('Chicken Keema & Special Cuts', [
    'Chicken Keema',
    'Chicken Breast Keema',
    'Chicken Boneless Keema',
    'Chicken Curry Cut',
    'Chicken Biryani Cut',
    'Chicken Fry Cut',
    'Chicken Small Pieces',
    'Chicken Medium Pieces',
    'Chicken Large Pieces',
  ], chickenReferenceImages.keema),
  ...addProducts('Chicken Internal Organs', [
    'Chicken Liver',
    'Chicken Gizzard',
    'Chicken Heart',
    'Chicken Intestine',
    'Chicken Kidney',
    'Chicken Lungs',
  ], chickenReferenceImages.organs),
  ...addProducts('Chicken Skin & Bones', [
    'Chicken Skin',
    'Chicken Fat',
    'Chicken Bones',
    'Chicken Breast Bones',
    'Chicken Leg Bones',
    'Chicken Back Bones',
    'Chicken Soup Bones',
  ], chickenReferenceImages.skinBones),
  ...addProducts('Special Chicken Cuts', [
    'Chicken Lollipop',
    'Chicken Winglets',
    'Chicken Drumettes',
    'Chicken Mid Wings',
    'Chicken Tenderloin',
    'Chicken Fillet',
    'Chicken Butterfly Cut',
    'Chicken Steak Cut',
  ], chickenReferenceImages.special),
  ...addProducts('Country Chicken (Nattu Kozhi)', [
    'Whole Nattu Kozhi',
    'Nattu Kozhi Curry Cut',
    'Nattu Kozhi Breast',
    'Nattu Kozhi Leg',
    'Nattu Kozhi Wings',
    'Nattu Kozhi Boneless',
    'Nattu Kozhi Keema',
    'Nattu Kozhi Liver',
    'Nattu Kozhi Gizzard',
  ], chickenReferenceImages.country),
]
