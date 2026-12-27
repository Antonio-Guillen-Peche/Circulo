import { useLayoutEffect, useRef, type RefObject } from 'react';
import './menus.css';

export type Paso = 'tab' | 'forward' | 'back';

// Cada ruta monta su propio contenido con key. No se animan las barras ni
// se deja una captura de la pantalla anterior por encima de los controles.
export function mostrarPantalla(elemento: HTMLElement, paso: Paso) {
  if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  elemento.dataset.emPaso = paso;
}

export function usePaso<R>(
  ref: RefObject<HTMLElement | null>, ruta: R, sentido: (desde: R, hasta: R) => Paso | null,
) {
  const anterior = useRef(ruta);
  useLayoutEffect(() => {
    const desde = anterior.current;
    anterior.current = ruta;
    if (desde === ruta || !ref.current) return;
    const paso = sentido(desde, ruta);
    if (paso) mostrarPantalla(ref.current, paso);
  }, [ref, ruta, sentido]);
}
