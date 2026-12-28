const unsplashImage = (id: string) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=640&q=80`

export const productImageCatalog = [
  { name: 'Rice & grains', keywords: ['rice', 'grain', 'millet'], url: unsplashImage('photo-1586201375761-83865001e31c') },
  { name: 'Flour & baking', keywords: ['flour', 'atta', 'baking'], url: unsplashImage('photo-1608198093002-ad4e005484d3') },
  { name: 'Bread & bakery', keywords: ['bread', 'bakery', 'bun'], url: unsplashImage('photo-1509440159596-0249088772ff') },
  { name: 'Milk & dairy', keywords: ['milk', 'dairy', 'cheese'], url: unsplashImage('photo-1550583724-b2692b85b150') },
  { name: 'Fresh vegetables', keywords: ['vegetable', 'veggie', 'produce'], url: unsplashImage('photo-1518843875459-f738682238a6') },
  { name: 'Fresh fruits', keywords: ['fruit', 'apple', 'orange'], url: unsplashImage('photo-1610832958506-aa56368176cf') },
  { name: 'Lentils & beans', keywords: ['lentil', 'dal', 'bean', 'pulse'], url: unsplashImage('photo-1515543904379-3d757afe72e4') },
  { name: 'Eggs', keywords: ['egg'], url: unsplashImage('photo-1506976785307-8732e854ad03') },
  { name: 'Cooking oil', keywords: ['oil', 'ghee'], url: unsplashImage('photo-1474979266404-7eaacbcd87c5') },
  { name: 'Beverages', keywords: ['drink', 'beverage', 'juice', 'water'], url: unsplashImage('photo-1544145945-f90425340c7e') },
  { name: 'Snacks', keywords: ['snack', 'chips', 'biscuit'], url: unsplashImage('photo-1599490659213-e2b9527bd087') },
  { name: 'Household goods', keywords: ['household', 'cleaning', 'soap'], url: unsplashImage('photo-1556228720-195a672e8a03') },
] as const
