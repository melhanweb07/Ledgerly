export type ChickenProductImage = {
  name: string
  category: string
  keywords: readonly string[]
  url: string
  sourceName: string
  imageTitle: string
  isReferenceImage: true
}

const chickenReferenceImages = {
  whole: 'https://images.unsplash.com/photo-1604503468506-a8da13d82791?auto=format&fit=crop&w=640&q=80',
  parts: 'https://images.unsplash.com/photo-1589927986089-35812388d1f4?auto=format&fit=crop&w=640&q=80',
  boneless: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=640&q=80',
  keema: 'https://images.unsplash.com/photo-1604503468506-a8da13d82791?auto=format&fit=crop&w=640&q=80',
  organs: 'https://images.unsplash.com/photo-1589927986089-35812388d1f4?auto=format&fit=crop&w=640&q=80',
  skinBones: 'https://images.unsplash.com/photo-1604503468506-a8da13d82791?auto=format&fit=crop&w=640&q=80',
  special: 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=640&q=80',
  country: 'https://images.unsplash.com/photo-1598515214211-89d3c73ae83b?auto=format&fit=crop&w=640&q=80',
} as const

const addProducts = (
  category: string,
  names: readonly string[],
  url: string,
  sourceName: string,
): ChickenProductImage[] => names.map((name) => ({
  name,
  category,
  keywords: [name.toLowerCase(), 'chicken'],
  url,
  sourceName,
  imageTitle: `${sourceName} reference photo`,
  isReferenceImage: true,
}))

export const chickenProductImages: readonly ChickenProductImage[] = [
  ...addProducts('Whole Chicken', [
    'Whole Chicken With Skin',
    'Whole Chicken Without Skin',
    'Whole Broiler Chicken',
    'Whole Country Chicken (Nattu Kozhi)',
    'Whole Chicken Cut into Pieces',
  ], chickenReferenceImages.whole, 'Whole Chicken'),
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
  ], chickenReferenceImages.parts, 'Chicken Body Parts'),
  ...addProducts('Boneless Chicken', [
    'Boneless Chicken Breast',
    'Boneless Chicken Thigh',
    'Boneless Chicken Leg',
    'Boneless Chicken Cubes',
    'Boneless Chicken Strips',
    'Boneless Chicken Slices',
    'Boneless Chicken Mince',
  ], chickenReferenceImages.boneless, 'Boneless Chicken'),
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
  ], chickenReferenceImages.keema, 'Chicken Keema'),
  ...addProducts('Chicken Internal Organs', [
    'Chicken Liver',
    'Chicken Gizzard',
    'Chicken Heart',
    'Chicken Intestine',
    'Chicken Kidney',
    'Chicken Lungs',
  ], chickenReferenceImages.organs, 'Chicken Internal Organs'),
  ...addProducts('Chicken Skin & Bones', [
    'Chicken Skin',
    'Chicken Fat',
    'Chicken Bones',
    'Chicken Breast Bones',
    'Chicken Leg Bones',
    'Chicken Back Bones',
    'Chicken Soup Bones',
  ], chickenReferenceImages.skinBones, 'Chicken Skin and Bones'),
  ...addProducts('Special Chicken Cuts', [
    'Chicken Lollipop',
    'Chicken Winglets',
    'Chicken Drumettes',
    'Chicken Mid Wings',
    'Chicken Tenderloin',
    'Chicken Fillet',
    'Chicken Butterfly Cut',
    'Chicken Steak Cut',
  ], chickenReferenceImages.special, 'Special Chicken Cuts'),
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
  ], chickenReferenceImages.country, 'Country Chicken'),
]
