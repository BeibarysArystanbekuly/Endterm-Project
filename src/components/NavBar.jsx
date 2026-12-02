import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { useAuth } from '../hooks/useAuth.js'
import LogoutButton from './LogoutButton.jsx'

export default function NavBar() {
  const { user, initializing } = useAuth()
  const location = useLocation()
  const [menu, setMenu] = useState({ open: false, route: null })
  const header = useRef(null)
  const toggle = useRef(null)
  const expanded = menu.open && menu.route === location.key

  function closeMenu() { setMenu({ open: false, route: null }) }

  useEffect(() => {
    if (!expanded) return
    const outside = (event) => {
      if (!header.current?.contains(event.target)) setMenu({ open: false, route: null })
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [expanded])

  return (
    <header className="topbar" ref={header} onKeyDown={(event) => {
      if (event.key === 'Escape' && expanded) { closeMenu(); toggle.current?.focus() }
    }}>
      <Link className="brand" to="/" aria-label="Endterm Project home">
        <span className="brand-mark" aria-hidden="true">E</span>
        Endterm Project<span className="badge">WORKSPACE</span>
      </Link>
      <button className="menu-toggle" type="button" ref={toggle}
        aria-expanded={expanded} aria-controls="primary-navigation" aria-label={expanded ? 'Close menu' : 'Open menu'}
        onClick={() => setMenu({ open: !expanded, route: location.key })}>
        <span aria-hidden="true">{expanded ? '×' : '☰'}</span>{expanded ? 'Close' : 'Menu'}
      </button>
      <nav id="primary-navigation" className="navigation" aria-label="Main navigation" data-expanded={expanded}
        onClick={(event) => { if (event.target.closest('a')) closeMenu() }}>
        <NavLink to="/" end>Home</NavLink>
        <NavLink to="/products">Products</NavLink>
        <NavLink to="/items">Items</NavLink>
        <NavLink to="/catalog">Public catalog</NavLink>
        <NavLink to="/dashboard">Dashboard</NavLink>
        <NavLink to="/about">About</NavLink>
        {initializing ? <span className="nav-auth-status" role="status">Checking session…</span> : user ? (
          <>
            <NavLink to="/baskets">My baskets</NavLink>
            <NavLink to="/purchases">Purchase history</NavLink>
            <NavLink to="/profile">Profile</NavLink>
            <LogoutButton className="nav-logout" />
          </>
        ) : (
          <>
            <NavLink to="/login">Login</NavLink>
            <NavLink to="/signup">Signup</NavLink>
          </>
        )}
      </nav>
    </header>
  )
}
