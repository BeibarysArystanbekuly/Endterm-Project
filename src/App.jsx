import { lazy, Suspense } from 'react'
import { Route, Routes, useLocation } from 'react-router'
import RootLayout from './layouts/RootLayout.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import OfflinePage from './pages/OfflinePage.jsx'
import LoadingState from './components/LoadingState.jsx'

const CompareBasketPage = lazy(() => import('./pages/CompareBasketPage.jsx'))
const ShoppingPlanPage = lazy(() => import('./pages/ShoppingPlanPage.jsx'))
const PurchaseHistoryPage = lazy(() => import('./pages/PurchaseHistoryPage.jsx'))
const PurchaseDetailsPage = lazy(() => import('./pages/PurchaseDetailsPage.jsx'))

const BasketsPage = lazy(() => import('./pages/BasketsPage.jsx'))
const BasketDetailsPage = lazy(() => import('./pages/BasketDetailsPage.jsx'))

const ProductsPage = lazy(() => import('./pages/ProductsPage.jsx'))
const ProductDetailsPage = lazy(() => import('./pages/ProductDetailsPage.jsx'))

const HomePage = lazy(() => import('./pages/HomePage.jsx'))
const AboutPage = lazy(() => import('./pages/AboutPage.jsx'))
const ItemsPage = lazy(() => import('./pages/ItemsPage.jsx'))
const ItemDetailsPage = lazy(() => import('./pages/ItemDetailsPage.jsx'))
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'))
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'))
const SignupPage = lazy(() => import('./pages/SignupPage.jsx'))
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage.jsx'))
const PublicCatalogPage = lazy(() => import('./pages/PublicCatalogPage.jsx'))

export default function App() {
  const location = useLocation()
  return (
    <Routes>
      <Route element={<RootLayout />}>
        <Route index element={<HomePage />} />
        <Route path="products">
          <Route index element={<ProductsPage />} />
          <Route path=":id" element={<ProductDetailsPage />} />
        </Route>
        <Route path="about" element={<AboutPage />} />
        <Route path="offline" element={<OfflinePage />} />
        <Route path="catalog" element={<PublicCatalogPage />} />
        <Route path="catalog/:id" element={<PublicCatalogPage />} />
        <Route path="items" element={<ItemsPage />}>
          <Route path="new" element={<ItemDetailsPage />} />
          <Route path=":id" element={<ItemDetailsPage />} />
        </Route>
        <Route path="login" element={<Suspense fallback={<LoadingState>Loading sign-in…</LoadingState>}><LoginPage /></Suspense>} />
        <Route path="signup" element={<Suspense fallback={<LoadingState>Loading signup…</LoadingState>}><SignupPage /></Suspense>} />
        <Route element={<ProtectedRoute />}>
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="baskets/:id/compare" element={<CompareBasketPage key={location.pathname} />} />
          <Route path="shopping-plans/:id" element={<ShoppingPlanPage key={location.pathname} />} />
          <Route path="purchases" element={<PurchaseHistoryPage />} />
          <Route path="purchases/:id" element={<PurchaseDetailsPage key={location.pathname} />} />
          <Route path="baskets" element={<BasketsPage />} />
          <Route path="baskets/:id" element={<BasketDetailsPage key={location.pathname} />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
