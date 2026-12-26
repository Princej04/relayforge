import { HashRouter, Route, Routes } from 'react-router'
import ApiKeyGate from './components/ApiKeyGate'
import Layout from './components/Layout'
import Dashboard from './pages/Dashboard'
import Destinations from './pages/Destinations'

export default function App() {
  return (
    <ApiKeyGate>
      <HashRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="destinations" element={<Destinations />} />
          </Route>
        </Routes>
      </HashRouter>
    </ApiKeyGate>
  )
}