import { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import LoadingState from '../components/LoadingState.jsx'
import ProductImage from '../components/ProductImage.jsx'
import ProductImport from '../components/ProductImport.jsx'
import { PRODUCT_FILTERS, formatPrice } from '../api/productModel.js'
import useProductQuery from '../hooks/useProductQuery.js'
import { useProducts } from '../hooks/useProducts.js'
import '../styles/products.css'

export default function ProductsPage() {
  const location = useLocation()
  const { query, rawSearch, queryString, changeQuery, isDebouncing } = useProductQuery()
  const { data, status, error, reload } = useProducts(queryString, !isDebouncing)
  useEffect(() => {
    if (status === 'success' && query.page !== data.page) changeQuery({ page: data.page }, { replace: true })
  }, [status, data, query.page, changeQuery])
  const facets = data?.facets || { categories: [], brands: [], stores: [] }
  const hasFilters = Boolean(rawSearch || PRODUCT_FILTERS.some((field) => query[field] !== ''))
  const changeFilter = (field, value) => changeQuery({ [field]: value, page: 1 })
  const clear = () => changeQuery(Object.fromEntries(['search', ...PRODUCT_FILTERS].map((field) => [field, '']).concat([['page', 1]])))

  return (
    <div className="products-page">
      <div className="page-heading"><div><p className="eyebrow">BasketWise products</p><h1>Know what goes in your basket.</h1><p className="intro">Explore real product information and compare clearly labelled demonstration prices.</p></div></div>
      <ProductImport />
      <section className="panel" aria-labelledby="products-title">
        <div className="section-heading"><div><h2 id="products-title">Products</h2><p className="product-note">Product information comes from Open Food Facts. All seeded store prices are fictional KZT examples dated 1 December 2026.</p></div><button onClick={reload} disabled={status === 'loading'}>Refresh</button></div>
        <div className="product-controls">
          <label className="product-search">Search products<input type="search" placeholder="Name, brand, or barcode" value={rawSearch} onChange={(event) => changeQuery({ search: event.target.value, page: 1 }, { replace: true })} /></label>
          <label>Sort products<select value={query.sort} onChange={(event) => changeFilter('sort', event.target.value)}><option value="name">Name A–Z</option><option value="name-desc">Name Z–A</option><option value="price">Package price: low to high</option><option value="price-desc">Package price: high to low</option><option value="unitPrice">Unit price: low to high</option><option value="unitPrice-desc">Unit price: high to low</option></select></label>
        </div>
        <div className="product-filters">
          <label>Category<select value={query.category} onChange={(event) => changeFilter('category', event.target.value)}><option value="">All categories</option>{facets.categories.map((value) => <option key={value}>{value}</option>)}{query.category && !facets.categories.includes(query.category) && <option>{query.category}</option>}</select></label>
          <label>Brand<select value={query.brand} onChange={(event) => changeFilter('brand', event.target.value)}><option value="">All brands</option>{facets.brands.map((value) => <option key={value}>{value}</option>)}{query.brand && !facets.brands.includes(query.brand) && <option>{query.brand}</option>}</select></label>
          <label>Store<select value={query.store} onChange={(event) => changeFilter('store', event.target.value)}><option value="">All stores</option>{facets.stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}{query.store && !facets.stores.some((store) => store.id === query.store) && <option value={query.store}>{query.store}</option>}</select></label>
          <label>Minimum package price (KZT)<input type="number" min="0" step="any" value={query.minPrice} onChange={(event) => changeFilter('minPrice', event.target.value)} /></label>
          <label>Maximum package price (KZT)<input type="number" min="0" step="any" value={query.maxPrice} onChange={(event) => changeFilter('maxPrice', event.target.value)} /></label>
          <label>Package unit<select value={query.unit} onChange={(event) => changeFilter('unit', event.target.value)}><option value="">All units</option><option value="g">Weight (g / kg)</option><option value="ml">Volume (ml / L)</option><option value="unknown">Unspecified</option></select></label>
          <label>Price observation age<select value={query.freshness} onChange={(event) => changeFilter('freshness', event.target.value)}><option value="">Any date</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></label>
          {hasFilters && <button onClick={clear}>Clear search and filters</button>}
        </div>
        <p className="product-note product-results-note">Unit prices use 1 kg or 1 L. Filter by package unit when comparing them. Missing package sizes stay unspecified.</p>
        {query.minPrice !== '' && query.maxPrice !== '' && query.minPrice > query.maxPrice && <p className="error product-results-note" role="alert">Minimum price must not exceed maximum price.</p>}
        <div aria-busy={status === 'loading'}>
          {status === 'loading' ? <LoadingState>{isDebouncing ? 'Waiting for your search…' : 'Loading products…'}</LoadingState> : status === 'error' ? <div className="state"><p role="alert">{error}</p><button onClick={reload}>Try again</button></div> : <>
            <p className="product-results-note" role="status">{data.total} products found</p>
            {data.data.length === 0 ? <div className="state"><h3>No matching products</h3><p>Change the filters or import a product by barcode.</p><button onClick={clear}>Clear search and filters</button></div> : <ul className="product-grid">{data.data.map((product) => <li key={product.id}>
              <Link className="product-card" to={{ pathname: `/products/${product.id}`, search: location.search }}>
                <ProductImage product={product} />
                <div className="product-card-copy"><span className="product-note">{product.category}</span><h3>{product.name}</h3><p>{product.brand || 'Brand unspecified'}</p><p>{product.packageLabel || 'Package size unspecified'}</p><strong>{product.lowestPrice === null ? 'No price recorded' : `From ${formatPrice(product.lowestPrice)}`}</strong><p className="product-note">{product.prices.length ? 'Demonstration prices' : 'Import complete · price needed'}</p>{product.unitPrice !== null && <p className="product-note">{formatPrice(product.unitPrice)} / {product.unit === 'g' ? 'kg' : 'L'}</p>}</div>
              </Link>
            </li>)}</ul>}
          </>}
        </div>
        <footer className="pagination"><label>Products per page <select value={query.limit} onChange={(event) => changeFilter('limit', event.target.value)}><option value="10">10</option><option value="20">20</option><option value="50">50</option></select></label><div className="page-controls"><span>{status === 'success' ? `Page ${data.page} of ${Math.max(1, data.totalPages)}` : 'Loading'}</span><button aria-label="Previous product page" disabled={status !== 'success' || data.page <= 1} onClick={() => changeQuery({ page: data.page - 1 })}>Previous</button><button aria-label="Next product page" disabled={status !== 'success' || data.page >= data.totalPages} onClick={() => changeQuery({ page: data.page + 1 })}>Next</button></div></footer>
      </section>
      <p className="product-attribution">Product data from <a href="https://world.openfoodfacts.org/" target="_blank" rel="noreferrer">Open Food Facts</a> under ODbL. Product images under CC BY-SA. <a href="https://world.openfoodfacts.org/terms-of-use" target="_blank" rel="noreferrer">Data and image licence terms</a>. Product imports are saved on this device.</p>
    </div>
  )
}
