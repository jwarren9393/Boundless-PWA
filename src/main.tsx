import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import { startInstallCapture } from './pwa/install'
import { registerServiceWorker } from './pwa/updates'
import './index.css'

// Must run before React: the browser offers `beforeinstallprompt` early and only once.
startInstallCapture()
void registerServiceWorker()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary scope="app">
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
