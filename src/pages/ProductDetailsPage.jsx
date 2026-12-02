import { Link, useLocation, useParams } from 'react-router'
import LoadingState from '../components/LoadingState.jsx'
import AddToBasket from '../components/AddToBasket.jsx'
import ProductImage from '../components/ProductImage.jsx'
import { useProduct } from '../hooks/useProducts.js'
import { formatPrice, unitPrice } from '../api/productModel.js'
import '../styles/products.css'

export default function ProductDetailsPage() {
  const { id } = useParams()
  const { search } = useLocation()
  const { data: product, status, error, reload } = useProduct(id)
  return <div className="products-page">
    <Link className="button" to={{ pathname: '/products', search }}>Back to products</Link>
    {status === 'loading' ? <LoadingState>Loading product details…</LoadingState> : status === 'missing' || status === 'error' ? <section className="panel state"><h1>{status === 'missing' ? 'Product not found' : 'Could not load product'}</h1><p role="alert">{error}</p>{status === 'error' && <button onClick={reload}>Try again</button>}</section> : <>
      <section className="panel product-detail">
        <ProductImage product={product} />
        <div><p className="eyebrow">BasketWise product details</p><h1>{product.name}</h1>
          <dl className="product-facts">
            <div><dt>Brand</dt><dd>{product.brand || 'Unspecified by source'}</dd></div>
            <div><dt>Barcode</dt><dd>{product.barcode}</dd></div>
            <div><dt>Category</dt><dd>{product.category}</dd></div>
            <div><dt>Package</dt><dd>{product.packageLabel || 'Unspecified by source'}</dd></div>
            <div><dt>Normalized quantity</dt><dd>{product.quantity ? `${product.quantity} ${product.unit}` : 'Unspecified; unit-price calculation unavailable'}</dd></div>
            <div><dt>Market tag</dt><dd>{product.market || 'Not specified by import'}</dd></div>
            <div><dt>Data source</dt><dd><a href={product.sourceUrl} target="_blank" rel="noreferrer">Open Food Facts product record</a></dd></div>
            <div><dt>Catalog snapshot</dt><dd>{new Date(product.importedAt).toLocaleDateString('en-GB', { timeZone: 'UTC' })}</dd></div>
          </dl>
        </div>
      </section>
      <AddToBasket product={product} />
      <section className="panel product-observations"><h2>Price observations</h2><p>All seeded prices below are fictional KZT examples. They demonstrate comparison and filtering. Product information is sourced independently from Open Food Facts.</p>
        {product.prices.length ? <div className="product-table-scroll"><table><caption>Demonstration prices by store and observation date</caption><thead><tr><th scope="col">Store</th><th scope="col">Package price</th><th scope="col">Unit price</th><th scope="col">Observed</th><th scope="col">Source</th></tr></thead><tbody>{product.prices.map((price) => <tr key={price.id}><td>{price.storeName}</td><td>{formatPrice(price.amount, price.currency)}</td><td>{unitPrice(product, price.amount) === null ? 'Unavailable' : `${formatPrice(unitPrice(product, price.amount), price.currency)} / ${product.unit === 'g' ? 'kg' : 'L'}`}</td><td>{price.observedAt}</td><td>Demonstration</td></tr>)}</tbody></table></div> : <p>No price observations have been recorded for this imported product.</p>}
      </section>
    </>}
  </div>
}
