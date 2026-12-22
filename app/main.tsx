import { createRoot } from 'react-dom/client';
import Presentation from './page';
import './globals.css';
import './moments.css';

const container = document.getElementById('root');
if (!container) throw new Error('Não foi encontrado o ecrã da apresentação.');
createRoot(container).render(<Presentation />);
