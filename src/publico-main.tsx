import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import PublicoApp from './PublicoApp'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PublicoApp />
  </StrictMode>,
)
