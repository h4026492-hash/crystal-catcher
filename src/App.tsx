import { Analytics } from '@vercel/analytics/react';
import CrystalCatcherGame from './components/CrystalCatcherGame';
import './styles.css';

function App() {
  return (
    <>
      <CrystalCatcherGame />
      <Analytics />
    </>
  );
}

export default App;
