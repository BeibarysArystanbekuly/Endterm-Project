import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { importProduct, lookupProduct } from '../services/products.js'
import ProductImage from './ProductImage.jsx'

export default function ProductImport() {
  const [barcode, setBarcode] = useState('')
  const [product, setProduct] = useState(null)
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const generation = useRef(0)
  useEffect(() => () => { generation.current += 1 }, [])

  async function search(event) {
    event.preventDefault()
    const request = ++generation.current
    setStatus('loading')
    setError('')
    setProduct(null)
    setResult(null)
    try {
      const found = await lookupProduct(barcode)
      if (request === generation.current) { setProduct(found); setStatus('ready') }
    } catch (failure) {
      if (request === generation.current) { setError(failure.message); setStatus('error') }
    }
  }

  async function save() {
    const request = ++generation.current
    setStatus('saving')
    setError('')
    try {
      const saved = await importProduct(product)
      if (request === generation.current) { setResult(saved); setStatus('saved') }
    } catch (failure) {
      if (request === generation.current) { setError(failure.message); setStatus('error') }
    }
  }

  return (
    <section className="panel product-import" aria-labelledby="import-title">
      <h2 id="import-title">Find a product by barcode</h2>
      <p>Look up Open Food Facts and preview the product before saving it to this browser. Prices are added separately.</p>
      <form onSubmit={search} className="product-import-form">
        <label>Product barcode<input inputMode="numeric" value={barcode} maxLength={14} required pattern="[0-9]{8,14}" placeholder="e.g. 3017620422003" disabled={status === 'saving'} onChange={(event) => {
          generation.current += 1
          setBarcode(event.target.value)
          setProduct(null)
          setResult(null)
          setStatus('idle')
          setError('')
        }} /></label>
        <button className="primary" disabled={['loading', 'saving'].includes(status)}>{status === 'loading' ? 'Looking up…' : 'Look up barcode'}</button>
      </form>
      {error && <p role="alert" className="error">{error}</p>}
      {product && <div className="product-import-preview">
        <ProductImage product={product} />
        <div><h3>{product.name}</h3><p>{product.brand || 'Brand unspecified'} · {product.packageLabel || 'Package size unspecified'}</p><p>{product.category}</p>
          {result ? <p role="status">{result.created ? 'Product saved.' : 'This product is already in your catalog.'} <Link to={`/products/${result.product.id}`}>View product</Link></p> : <button onClick={save} disabled={status === 'saving'}>{status === 'saving' ? 'Saving…' : 'Import product'}</button>}
        </div>
      </div>}
    </section>
  )
}
