import { groceryProductImages } from './groceryProductImages'
import { chickenProductImages } from './chickenProductImages'

export type ProductImageAttribution = {
  title: string
  creator: string
  sourceUrl: string
  license: string
  licenseUrl: string
}

export type ProductImageCatalogEntry = {
  name: string
  category: string
  keywords: readonly string[]
  url: string
  sourceName?: string
  isReferenceImage?: boolean
  attribution?: ProductImageAttribution
}

const unsplashImage = (id: string) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=640&q=80`

const groceryCatalog: readonly ProductImageCatalogEntry[] = groceryProductImages

const generalImageCatalog: ProductImageCatalogEntry[] = [
  { name: 'Rice & grains (general)', category: 'General images', keywords: ['rice', 'grain', 'millet'], url: unsplashImage('photo-1586201375761-83865001e31c') },
  { name: 'Flour & baking (general)', category: 'General images', keywords: ['flour', 'atta', 'baking'], url: unsplashImage('photo-1608198093002-ad4e005484d3') },
  { name: 'Bread & bakery (general)', category: 'General images', keywords: ['bread', 'bakery', 'bun'], url: unsplashImage('photo-1509440159596-0249088772ff') },
  { name: 'Milk & dairy (general)', category: 'General images', keywords: ['milk', 'dairy', 'cheese'], url: unsplashImage('photo-1550583724-b2692b85b150') },
  { name: 'Fresh vegetables (general)', category: 'General images', keywords: ['vegetable', 'veggie', 'produce'], url: unsplashImage('photo-1518843875459-f738682238a6') },
  { name: 'Fresh fruits (general)', category: 'General images', keywords: ['fruit', 'apple', 'orange'], url: unsplashImage('photo-1610832958506-aa56368176cf') },
  { name: 'Lentils & beans (general)', category: 'General images', keywords: ['lentil', 'dal', 'bean', 'pulse'], url: unsplashImage('photo-1515543904379-3d757afe72e4') },
  { name: 'Eggs (general)', category: 'General images', keywords: ['egg'], url: unsplashImage('photo-1506976785307-8732e854ad03') },
  { name: 'Cooking oil (general)', category: 'General images', keywords: ['oil', 'ghee'], url: unsplashImage('photo-1474979266404-7eaacbcd87c5') },
  { name: 'Beverages (general)', category: 'General images', keywords: ['drink', 'beverage', 'juice', 'water'], url: unsplashImage('photo-1544145945-f90425340c7e') },
  { name: 'Snacks (general)', category: 'General images', keywords: ['snack', 'chips', 'biscuit'], url: unsplashImage('photo-1599490659213-e2b9527bd087') },
  { name: 'Household goods (general)', category: 'General images', keywords: ['household', 'cleaning', 'soap'], url: unsplashImage('photo-1556228720-195a672e8a03') },
]

export const productImageCatalog: ProductImageCatalogEntry[] = [
  ...groceryCatalog,
  ...chickenProductImages,
  ...generalImageCatalog,
]

export const productImageCategories = [
  ...new Set([
    ...groceryCatalog.map((image) => image.category),
    ...chickenProductImages.map((image) => image.category),
  ]),
]

export function getProductImageCatalogForBusinessType(businessType: string): ProductImageCatalogEntry[] {
  if (businessType === 'grocery') return [...groceryCatalog]
  if (businessType === 'chicken') return [...chickenProductImages]
  return productImageCatalog
}

const productImageAttributionByUrl = new Map<string, ProductImageAttribution>()
for (const image of [...groceryCatalog, ...chickenProductImages]) {
  if (image.attribution) productImageAttributionByUrl.set(image.url, image.attribution)
}

export function getProductImageAttribution(imageUrl: string | null | undefined) {
  return imageUrl ? productImageAttributionByUrl.get(imageUrl) : undefined
}
