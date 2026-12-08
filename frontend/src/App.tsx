import { BrowserRouter } from 'react-router'
import { ProveedorAvisos } from './components/ui/ProveedorAvisos'
import { ProveedorSesion } from './features/autenticacion/ProveedorSesion'
import { RutasApp } from './routes/RutasApp'

function App() {
  return (
    <BrowserRouter>
      <ProveedorAvisos>
        <ProveedorSesion>
          <RutasApp />
        </ProveedorSesion>
      </ProveedorAvisos>
    </BrowserRouter>
  )
}

export default App
