import { getProductImageAttribution } from '../data/productImageCatalog'

export default function ProductImageAttribution({ imageUrl }: { imageUrl: string | null }) {
  const attribution = getProductImageAttribution(imageUrl)
  if (!attribution) return null

  return (
    <span className="product-image-attribution">
      Photo: <a href={attribution.sourceUrl} target="_blank" rel="noreferrer" title={attribution.title}>{attribution.creator}</a>
      {' · '}
      {attribution.licenseUrl
        ? <a href={attribution.licenseUrl} target="_blank" rel="noreferrer">{attribution.license}</a>
        : <span>{attribution.license}</span>}
    </span>
  )
}
