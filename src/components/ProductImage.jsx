import { useState } from 'react'

export default function ProductImage({ product }) {
  const [failedUrl, setFailedUrl] = useState(null)
  if (!product.imageUrl || failedUrl === product.imageUrl) {
    return <div className="product-image product-image-placeholder" role="img" aria-label={`No image available for ${product.name}`}>No image available</div>
  }
  return <img className="product-image" src={product.imageUrl} alt={product.name} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailedUrl(product.imageUrl)} />
}
