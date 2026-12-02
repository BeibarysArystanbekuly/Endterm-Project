import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router'
import BasketsProvider from '../context/BasketsProvider.jsx'
import NavBar from '../components/NavBar.jsx'
import LoadingState from '../components/LoadingState.jsx'
import UpdateNotification from '../components/UpdateNotification.jsx'
import ConnectionIndicator from '../components/ConnectionIndicator.jsx'
import NavigationBoundary from '../components/NavigationBoundary.jsx'

export default function RootLayout() {
  const location = useLocation()
  return (
    <BasketsProvider><div className="app-shell">
      <a className="skip-link" href="#main-content" onClick={(event) => { event.preventDefault(); document.getElementById('main-content').focus() }}>Skip to content</a>
      <NavBar />
      <UpdateNotification />
      <ConnectionIndicator />
      <main id="main-content" tabIndex={-1}>
        <NavigationBoundary resetKey={location.pathname}>
          <Suspense fallback={<LoadingState />}>
            <Outlet />
          </Suspense>
        </NavigationBoundary>
        <footer className="page-footer"><span>Made for the details that matter.</span><span>ENDTERM PROJECT / YOUR COLLECTION</span></footer>
      </main>
    </div></BasketsProvider>
  )
}
