import './borde-ios.js';
import './borde-ios.css';
import './buscador-comun.css';
import './buscador-comun.js';
import { montar } from './App';
import { vigilarActualizaciones } from './actualizaciones.js';

montar();

// Funcionamiento sin conexión.
if ('serviceWorker' in navigator && window.isSecureContext && import.meta.env.PROD) {
  addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then((registro) => vigilarActualizaciones(registro, 'Círculo'))
      .catch(() => {});
  });
}
