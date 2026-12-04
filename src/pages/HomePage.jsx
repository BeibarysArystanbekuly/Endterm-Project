import { Link } from 'react-router'
import GroceryIllustration from '../components/GroceryIllustration.jsx'
import '../styles/pages.css'

export default function HomePage() {
  return <>
    <section className="panel home-hero" aria-labelledby="home-title">
      <div className="home-copy"><p className="eyebrow">BasketWise · Shop with a plan</p><h1 id="home-title">A smarter <span>basket</span> starts here.</h1><p className="intro">Compare the cost of your whole shopping basket. See when splitting a trip across stores is worth the travel, then save your plan.</p><div className="form-actions"><Link className="button primary" to="/products">Explore products</Link><Link className="button" to="/baskets">Plan my basket</Link></div><Link className="inline-link" to="/about">How BasketWise works →</Link></div>
      <div className="basketwise-hero-panel"><GroceryIllustration /><span className="eyebrow">Make the whole trip count</span><h2>Products + travel.<br />One clear total.</h2><ul><li>Compare complete baskets across stores</li><li>Check your budget before you go</li><li>Keep a snapshot of every recorded trip</li></ul><p className="product-note">Real product information. Clearly labeled fictional demo prices.</p></div>
    </section>
    <section className="about-features" aria-label="Your shopping workflow"><article><span className="feature-number">01</span><h2>Build your basket</h2><p>Browse 100 products, choose package quantities, and set a budget.</p></article><article><span className="feature-number">02</span><h2>Compare the trip</h2><p>Compare one-store and split-store options with your travel cost included.</p></article><article><span className="feature-number">03</span><h2>Learn from your history</h2><p>Save a plan, record a purchase, and explore your spending dashboard.</p><Link to="/dashboard">Open shopping dashboard →</Link></article></section>
  </>
}
