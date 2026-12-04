import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router'
import './styles/global.css'
import './styles/app.css'
import './styles/responsive.css'
import './styles/theme.css'
import App from './App.jsx'
import AuthProvider from './context/AuthProvider.jsx'
import { registerServiceWorker } from './services/pwa.js'

registerServiceWorker()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <HashRouter>
        <App />
      </HashRouter>
    </AuthProvider>
  </StrictMode>,
)
