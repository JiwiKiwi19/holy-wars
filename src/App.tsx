import Phone from './Phone'
import Screen from './Screen'

export default function App() {
  return window.location.pathname.replace(/\/+$/, '') === '/screen' ? <Screen /> : <Phone />
}
