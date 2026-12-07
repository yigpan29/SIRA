import { BrowserRouter } from 'react-router'
import { ProveedorAvisos } from './components/ui/ProveedorAvisos'
import { RutasApp } from './routes/RutasApp'

function App() {
  return (
    <BrowserRouter>
      <ProveedorAvisos>
        <RutasApp />
      </ProveedorAvisos>
    </BrowserRouter>
  )
}

export default App
