import { version } from '../package.json';

let registroActual;

// La nueva versión ya está completa en el dispositivo cuando se ofrece el cambio.
function consultar(servicio, datos) {
  return new Promise((resolve) => {
    const canal = new MessageChannel();
    const terminar = (valor) => {
      clearTimeout(limite);
      canal.port1.close();
      resolve(valor);
    };
    const limite = setTimeout(() => terminar(null), 6000);
    canal.port1.onmessage = (e) => terminar(e.data);
    try {
      servicio.postMessage(datos, [canal.port2]);
    } catch {
      terminar(null);
    }
  });
}

function aviso(mensaje, instalar = null) {
  const panel = document.createElement('dialog');
  panel.id = 'actualizar-app';
  panel.className = 'em-menu em-hoja em-actualizaciones';
  panel.setAttribute('aria-labelledby', 'actualizar-titulo');
  panel.setAttribute('aria-describedby', 'actualizar-texto');
  panel.innerHTML = `
    <span class="color-estado-dialogo" aria-hidden="true"></span>
    <div class="em-superficie">
      <div class="em-titulo">
        <h2 id="actualizar-titulo" tabindex="-1" autofocus>Actualizaciones</h2>
        <button type="button" class="cerrar-actualizacion" aria-label="Cerrar ventana">
          <svg class="em-icono" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18L18 6"/></svg>
        </button>
      </div>
      <div class="em-contenido">
        <p id="actualizar-texto" class="em-nota actualizacion-texto" role="status"></p>
        <button type="button" class="em-principal"></button>
        <button type="button" class="em-secundario actualizacion-despues">Más tarde</button>
      </div>
    </div>`;
  const texto = panel.querySelector('#actualizar-texto');
  const cerrar = panel.querySelector('.cerrar-actualizacion');
  const ahora = panel.querySelector('.em-principal');
  const despues = panel.querySelector('.actualizacion-despues');
  let aplicar = instalar;
  let aplicando = false;
  const previo = document.documentElement.style.overflow;
  const salir = () => { if (!aplicando) panel.close(); };
  function mostrar(contenido, accion = null) {
    aplicar = accion;
    texto.textContent = contenido;
    ahora.textContent = aplicar ? 'Actualizar ahora' : 'Cerrar';
    despues.hidden = !aplicar;
  }
  mostrar(mensaje, instalar);
  despues.onclick = cerrar.onclick = salir;
  panel.addEventListener('click', (e) => { if (e.target === panel) salir(); });
  panel.addEventListener('cancel', (e) => { if (aplicando) e.preventDefault(); });
  panel.addEventListener('close', () => {
    panel.remove();
    document.documentElement.style.overflow = previo;
  }, { once: true });
  ahora.onclick = async () => {
    if (!aplicar) return salir();
    if (aplicando) return;
    aplicando = ahora.disabled = despues.disabled = cerrar.disabled = true;
    ahora.textContent = 'Actualizando…';
    if (await aplicar().catch(() => false)) {
      window.location.reload();
    } else {
      mostrar('No se ha podido actualizar. Puedes seguir usando la versión actual.');
      aplicando = ahora.disabled = despues.disabled = cerrar.disabled = false;
      ahora.focus();
    }
  };
  document.body.append(panel);
  panel.showModal();
  document.documentElement.style.overflow = 'hidden';
  return { panel, mostrar };
}

function instalar(registro, pendiente) {
  return async () => {
    const r = await consultar(registro.active, { tipo: 'instalar-version', version: pendiente.version });
    return r?.ok === true;
  };
}

function esperarActivacion(obrero) {
  if (!obrero || obrero.state === 'activated') return Promise.resolve();
  return new Promise((resolve, reject) => {
    const espera = setTimeout(() => terminar(false), 9000);
    function terminar(activa) {
      clearTimeout(espera);
      obrero.removeEventListener('statechange', cambio);
      if (activa) resolve();
      else reject(new Error('Actualización incompleta'));
    }
    function cambio() {
      if (obrero.state === 'activated') terminar(true);
      if (obrero.state === 'redundant') terminar(false);
    }
    obrero.addEventListener('statechange', cambio);
    cambio();
  });
}

async function actualizarRegistro(registro) {
  let reloj;
  try {
    return await Promise.race([
      registro.update(),
      new Promise((_, rechazar) => { reloj = setTimeout(() => rechazar(new Error('Sin respuesta')), 9000); }),
    ]);
  } finally {
    clearTimeout(reloj);
  }
}

export async function buscarActualizacion(conUbicacion = false) {
  if (document.querySelector('dialog[open]')) return;
  const vista = aviso('Buscando actualizaciones…');
  try {
    const registro = conUbicacion ? await navigator.serviceWorker?.getRegistration() : registroActual;
    if (!registro || !navigator.onLine) throw new Error('Sin conexión');
    // Consultar primero la copia ya descargada; el aviso solo ofrece versiones completas.
    let pendiente = registro.active && await consultar(registro.active, { tipo: 'consultar-version' });
    if (!pendiente?.version) {
      const actualizada = registro.installing || registro.waiting ? registro : await actualizarRegistro(registro);
      await esperarActivacion(actualizada.installing || actualizada.waiting);
      pendiente = registro.active && await consultar(registro.active, { tipo: 'consultar-version' });
    }
    if (!vista.panel.open) return;
    if (pendiente?.version) {
      vista.mostrar('Hay una actualización disponible. Tus notas y ajustes se conservan.', instalar(registro, pendiente));
    } else if (pendiente && pendiente.ok !== false) {
      vista.mostrar('Ya tienes la última versión, la ' + version + '.');
    } else {
      throw new Error('No se ha podido comprobar');
    }
  } catch {
    if (vista.panel.open) vista.mostrar('No se han podido comprobar las actualizaciones. Tienes Círculo ' + version + '.');
  }
}

// Una sola pregunta por apertura. Al volver del segundo plano se comprueba de nuevo.
// Esperamos a la siguiente apertura si se está escribiendo o hay otra ventana abierta.
export function vigilarActualizaciones(registro, nombre) {
  if (!registro) return () => {};
  registroActual = registro;
  const servicio = navigator.serviceWorker;
  let ofrecida = false;
  let enUso = false;
  let editando;
  const actividad = (e) => {
    enUso = true;
    if (e.type === 'input') editando = e.target;
  };
  const ocupada = () => document.hidden || ofrecida || enUso || editando?.isConnected ||
    document.activeElement?.matches('input, textarea, [contenteditable=true]') ||
    document.querySelector('dialog[open], #apertura, [role=dialog]:not([hidden])') ||
    document.querySelector('#query')?.value || window.speechSynthesis?.speaking;
  async function comprobar() {
    const actual = registro.active;
    if (!actual || ocupada()) return;
    const pendiente = await consultar(actual, { tipo: 'consultar-version' });
    if (!pendiente?.version || registro.active !== actual || ocupada()) return;
    ofrecida = true;
    aviso(nombre + ' tiene una nueva versión. Tus notas y ajustes se conservan.', instalar(registro, pendiente));
  }
  function buscar() {
    if (document.hidden) return;
    void comprobar();
    if (navigator.onLine && !registro.installing) registro.update().catch(() => {});
  }
  function volver() {
    if (document.hidden) return;
    ofrecida = !!document.getElementById('actualizar-app');
    enUso = false;
    buscar();
  }
  document.addEventListener('visibilitychange', volver);
  document.addEventListener('circulo-listo', buscar);
  window.addEventListener('online', buscar);
  servicio.addEventListener('controllerchange', comprobar);
  for (const tipo of ['pointerdown', 'keydown', 'input']) window.addEventListener(tipo, actividad, true);
  buscar();
  return () => {
    ofrecida = true;
    document.removeEventListener('visibilitychange', volver);
    document.removeEventListener('circulo-listo', buscar);
    window.removeEventListener('online', buscar);
    servicio.removeEventListener('controllerchange', comprobar);
    for (const tipo of ['pointerdown', 'keydown', 'input']) window.removeEventListener(tipo, actividad, true);
  };
}
