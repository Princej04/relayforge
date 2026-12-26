import { HashRouter, Route, Routes } from 'react-router'
import ApiKeyGate from './components/ApiKeyGate'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Destinations from './pages/Destinations'
import DeadLetters from './pages/DeadLetters'
import DeliveryDetails from './pages/DeliveryDetails'
import Events from './pages/Events'

export default function App() {
  return (
    <ApiKeyGate>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="destinations" element={<Destinations />} />
            <Route path="events" element={<Events />} />
            <Route path="deliveries/:id" element={<DeliveryDetails />} />
            <Route path="dlq" element={<DeadLetters />} />
          </Route>
        </Routes>
      </HashRouter>
    </ApiKeyGate>
  )
}