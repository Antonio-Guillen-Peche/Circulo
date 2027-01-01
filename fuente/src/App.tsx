import './buscador.css';
import { buscadorAbierto } from './buscador.js';
import './desplazamiento.js';
import { buscarActualizacion } from './actualizaciones.js';
import './estilos.css';
import './copias.css';
import { Copias } from './Copias.jsx';
import { copiasCirculo } from './copiasCirculo.js';
import { version } from '../package.json';
import { createRoot } from 'react-dom/client';
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { PLAN, confiteor } from './datos';
import { examenLocal, observarExamen, preguntasActivas, subtituloExamen } from '../../examen.js';
import original from '../../examen.json';
import { Evangelio } from './Evangelio';
import { PRECES, type LineaPreces } from './preces';
import { vigilarSilabas } from './silabas.js';
import { Preguntas as GestorPreguntas } from './Preguntas';
import { AjustesLectura, BotonAa, Fila, Grupo, Hoja, Icono, Interlineado, PanelAa } from './menus/Menus';
import { useAjusteMenus } from './menus/Desenfoque';
import { MenuCristal } from './menus/MenuCristal';
import { usePaso } from './menus/Transiciones';

type Preguntas = { id: number; texto: string }[];

/* ---------- Datos guardados en el móvil (mismas claves que la versión anterior) ---------- */

type Fondo = 'blanco' | 'claro' | 'noche';
type Tema = Fondo | 'auto';
type Prep = {
  sacerdote: boolean;
  omitir: number[];
  comentarios: Record<string, string>;
  notas: Record<string, string>;
  fs: number;
  tema: Tema;
  alinear?: 'justify' | 'left';
  tamanoPersonal?: boolean;
  interlineado?: number;
  desenfoque?: boolean;
};
type Notas = Record<string, Record<string, string | number>>;

const KEY = 'circulo-estudios-1';
const KEYN = 'circulo-notas-1';
function leer<T>(clave: string, defecto: T): T {
  try {
    return { ...defecto, ...JSON.parse(localStorage.getItem(clave) || '{}') };
  } catch {
    return defecto;
  }
}
function guardar(clave: string, valor: unknown) {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
    window.dispatchEvent(new Event('circulo-guardado'));
    return true;
  } catch {
    return false;
  }
}
const consultaOscuro = () => window.matchMedia?.('(prefers-color-scheme: dark)');
function useOscuro() {
  const [oscuro, setOscuro] = useState(() => !!consultaOscuro()?.matches);
  useEffect(() => {
    const m = consultaOscuro();
    if (!m) return;
    const cambio = () => setOscuro(m.matches);
    m.addEventListener?.('change', cambio);
    return () => m.removeEventListener?.('change', cambio);
  }, []);
  return oscuro;
}
const inicialPrep = (): Prep => {
  const p = leer<Omit<Prep, 'tema'> & { tema: string }>(KEY, {
    sacerdote: false,
    omitir: [],
    comentarios: {},
    notas: {},
    fs: 17.28,
    tema: 'auto',
  });
  // La versión anterior guardaba '', 'dark' o 'light'.
  const tema: Tema =
    p.tema === 'auto'
      ? 'auto'
      : p.tema === 'dark' || p.tema === 'noche'
        ? 'noche'
        : p.tema === 'light' || p.tema === 'claro'
          ? 'claro'
          : 'blanco';
  // Tamaños de la versión anterior → los equivalentes actuales.
  const anterior = ({ 16: 15.5, 18: 17.28, 21: 20, 24: 23 } as Record<number, number>)[p.fs] ?? p.fs;
  const tamanoPersonal = p.tamanoPersonal === true && Number.isInteger(p.fs) && p.fs >= 18 && p.fs <= 31;
  const fs = tamanoPersonal ? p.fs : [15.5, 17.28, 20, 23].includes(anterior) ? anterior : 17.28;
  const interlineado = [1.45, 1.62, 1.85].includes(p.interlineado ?? 0) ? p.interlineado : 1.62;
  return { ...p, tema, fs, tamanoPersonal, interlineado, alinear: p.alinear === 'left' ? 'left' : 'justify' };
};

const hoy = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};
const fechaLarga = (f: string, conAnio = true) =>
  new Date(f + 'T12:00:00')
    .toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: conAnio ? 'numeric' : undefined })
    .replace(/^./, (c) => c.toUpperCase());
const sinTildes = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/* ---------- Partes del Círculo ---------- */

type Parte = { n: string; t: string; s?: string; p?: string; nota?: string };
type PartePreparada = Parte & { nota: string };

const PARTES: Parte[] = [
  { n: 'I', t: 'Invocación al Espíritu Santo', s: 'Veni, Sancte Spíritus · Sancta María, Spes nostra', p: 'De rodillas' },
  { n: 'II', t: 'Comentario del Evangelio', nota: 'evangelio' },
  { n: 'III', t: 'Lectura del plan de vida', s: 'La hace quien dirige', p: 'De pie' },
  { n: 'IV', t: 'Comentario de una Norma o Costumbre', s: 'O de algún aspecto del espíritu de la Obra', nota: 'norma' },
  { n: 'V', t: 'Examen' },
  { n: 'VI', t: 'Lectura y comentario', s: 'De algún libro espiritual o charla', nota: 'lectura' },
  { n: 'VII', t: 'Charla sobre asuntos de la Obra', nota: 'asuntos' },
  { n: 'VIII', t: 'Preces' },
];
const PARTES_PREPARABLES = PARTES.filter((p): p is PartePreparada => !!p.nota);
// Solo se toman notas en el Evangelio (II), la Norma o Costumbre (IV), el Examen (V) y la lectura (VI).
const CON_NOTAS = [2, 4, 5, 6];

/* ---------- Pequeñas piezas ---------- */

const Cruz = () => (
  <svg className="cruz" viewBox="0 0 20 20" aria-label="cruz" role="img">
    <path d="M8.6 2h2.8l-.5 6.4 6.4-.5v2.8l-6.4-.5.5 6.4H8.6l.5-6.4-6.4.5V7.9l6.4.5z" />
  </svg>
);
const Orn = () => (
  <div className="orn" aria-hidden="true">
    <svg viewBox="0 0 20 20">
      <path d="M8.6 2h2.8l-.5 6.4 6.4-.5v2.8l-6.4-.5.5 6.4H8.6l.5-6.4-6.4.5V7.9l6.4.5z" />
    </svg>
  </div>
);
const Pie = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="4" r="2" />
    <path d="M12 7v7M8 10h8M12 14l-3 7M12 14l3 7" />
  </svg>
);
const Rodillas = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="11" cy="4" r="2" />
    <path d="M11 7v6l5 1v6M11 13l-4 7h9M7 10h8" />
  </svg>
);
const Postura = ({ p }: { p: string }) => (
  <div className="postura">
    <span className="pos">
      {p === 'De pie' ? <Pie /> : <Rodillas />} {p}
    </span>
  </div>
);
function VR({ r, children }: { r?: boolean; children: ReactNode }) {
  return (
    <div className="vr">
      <span className="sig">{r ? '℟' : '℣'}</span>
      <div className="lat">{children}</div>
    </div>
  );
}
const Santiguarse = () => (
  <span className="rub" style={{ fontSize: '.85em' }}>
    (santiguarse)
  </span>
);
const Rub = ({ children }: { children: ReactNode }) => <p className="rub">{children}</p>;
const Lat = ({ children }: { children: ReactNode }) => <p className="tx lat">{children}</p>;
// El Confíteor del guion lleva <b> en la variante «tibi, pater / te, pater».
const Html = ({ html }: { html: string }) => <span dangerouslySetInnerHTML={{ __html: html }} />;

function FilaEnlace({ href, titulo, icono, detalle, onClick }: {
  href: string;
  titulo: string;
  icono: ReactNode;
  detalle?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <a className="row" href={href} onClick={onClick}>
      <span className="n" aria-hidden="true">{icono}</span>
      <span className="t">{titulo}{detalle}</span>
      <span className="ch" aria-hidden="true"><Icono nombre="der" /></span>
    </a>
  );
}

/* ---------- Cuerpo de cada parte ---------- */

function Invocacion() {
  return (
    <>
      <Postura p="De rodillas" />
      <Rub>Estando todos de rodillas, quien dirige dice:</Rub>
      <Lat>Veni, Sancte Spíritus, reple tuórum corda fidélium: et tui amóris in eis ignem accénde.</Lat>
      <VR>Emítte Spíritum tuum, et creabúntur.</VR>
      <VR r>
        <b>Et renovábis fáciem terræ.</b>
      </VR>
      <Lat>Orémus.</Lat>
      <Lat>
        Deus, qui corda fidélium Sancti Spíritus illustratióne docuísti; da nobis in eódem Spíritu recta sápere; et de
        eius semper consolatióne gaudére. Per Christum Dóminum nostrum.
      </Lat>
      <VR r>
        <b>Amen.</b>
      </VR>
      <VR>
        In nómine Patris <Cruz /> et Fílii et Spíritus Sancti. <b>Amen.</b>
      </VR>
      <Lat>Sancta María, Spes Nostra, Sedes Sapiéntiæ.</Lat>
      <VR r>
        <b>Ora pro nobis.</b>
      </VR>
    </>
  );
}
function PlanDeVida() {
  return (
    <>
      <Postura p="De pie" />
      <Rub>Lo hace quien dirige y todos oyen esta lectura de pie.</Rub>
      <h3>Plan de vida</h3>
      <dl className="box plan">
        {PLAN.map(([k, v]) => (
          <Fragment key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </Fragment>
        ))}
      </dl>
    </>
  );
}
function NotaDirector({ clave, titulo, prep }: { clave: string; titulo: string; prep: Prep }) {
  const txt = prep.notas[clave];
  return txt ? (
    <div className="nota">
      <strong>Notas de preparación</strong>
      <p>{txt}</p>
    </div>
  ) : (
    <div className="nota">
      <strong>{titulo}</strong>Quien dirige puede preparar sus notas en <a href={'#preparar/' + clave}>Preparar el Círculo</a> y
      aparecerán aquí.
    </div>
  );
}
function Absolucion() {
  return (
    <>
      <VR>
        A vínculis peccatórum nostrórum <Cruz /> <Santiguarse /> absólvat nos omnípotens et miséricors Dóminus.
      </VR>
      <VR r>
        <b>Amen.</b>
      </VR>
    </>
  );
}
type ConPreguntas = { prep: Prep; cambiar: (p: Partial<Prep>) => void; preguntas: Preguntas };

function Examen({ prep, cambiar, preguntas }: ConPreguntas) {
  const [marcada, setMarcada] = useState(0);
  const activas = preguntasActivas(preguntas, prep.omitir);
  const omitidas = preguntas.length - activas.length;
  return (
    <>
      <Rub>
        Teniendo en cuenta las circunstancias de los asistentes, para no alargar demasiado el Círculo, el que dirige puede
        decidir previamente si conviene omitir unas pocas preguntas, y añadir algún comentario para resaltar o explicar
        mejor alguna pregunta.
      </Rub>
      <h3>Examen</h3>
      {omitidas > 0 && (
        <p className="om">
          {omitidas === 1 ? 'Se omite 1 pregunta' : 'Se omiten ' + omitidas + ' preguntas'} ·{' '}
          <a href="#preparar">cambiar</a>
        </p>
      )}
      {!preguntas.length && <p className="om">El examen no tiene preguntas.</p>}
      {activas.length > 0 && (
        <div className="list preguntas-del-circulo">
          {activas.map(({ id: n, texto, numero }) => (
            <button
              key={n}
              type="button"
              className={'preg' + (marcada === n ? ' on' : '')}
              aria-pressed={marcada === n}
              onClick={() => setMarcada(marcada === n ? 0 : n)}
            >
              <span className="nm">{numero}.</span>
              <span>{texto}</span>
              {prep.comentarios[n] && <span className="com">{prep.comentarios[n]}</span>}
            </button>
          ))}
        </div>
      )}
      <VR>
        Adiutórium nostrum in nómine Dómini <Cruz /> <Santiguarse />
      </VR>
      <VR r>
        <b>Qui fecit coélum et terram.</b>
      </VR>
      <h3>Confíteor</h3>
      <QuienDirige prep={prep} cambiar={cambiar} largo />
      <div key={String(prep.sacerdote)} className="fundido">
      {prep.sacerdote ? (
        <>
          <Rub>Si quien dirige el Círculo es sacerdote, reza el Confíteor él:</Rub>
          <Lat>
            <Html html={confiteor(false)} />
          </Lat>
          <Rub>Después todos responden:</Rub>
          <VR>Misereátur tui omnípotens Deus, et, dimíssis peccátis tuis, perdúcat te ad vitam ætérnam.</VR>
          <VR r>
            <b>Amen.</b>
          </VR>
          <Rub>
            A continuación todos, excepto el sacerdote que dirige, rezan el Confíteor y en vez de «vobis, fratres» y «vos,
            fratres» dicen «tibi, pater» y al final «te, pater»:
          </Rub>
          <Lat>
            <Html html={confiteor(true)} />
          </Lat>
          <VR>Misereátur vestri omnípotens Deus, et, dimíssis peccátis vestris, perdúcat vos ad vitam ætérnam.</VR>
          <VR r>
            <b>Amen.</b>
          </VR>
          <Absolucion />
        </>
      ) : (
        <>
          <Rub>Si quien dirige el Círculo no es sacerdote, rezan todos juntos, una sola vez, el Confíteor:</Rub>
          <Lat>
            <Html html={confiteor(false)} />
          </Lat>
          <Rub>Después se dice:</Rub>
          <VR>Misereátur nostri omnípotens Deus, et, dimíssis peccátis nostris, perdúcat nos ad vitam ætérnam.</VR>
          <VR r>
            <b>Amen.</b>
          </VR>
          <Absolucion />
        </>
      )}
      </div>
      <h3>Acto penitencial</h3>
      <Rub>
        Luego, quien libremente y después de haberlo consultado con antelación, desee hacer un acto penitencial,
        poniéndose de rodillas, manifestará alguna falta —no pecados ni cuestiones de conciencia—, diciendo al comenzar:
      </Rub>
      <p className="tx">
        <b>«En la presencia de Dios Nuestro Señor me acuso…»</b>
      </p>
      <Rub>y al terminar:</Rub>
      <p className="tx">
        <b>«… por estas culpas pido perdón y penitencia».</b>
      </p>
      <Rub>Quien dirige sugiere una breve oración o una pequeña mortificación, según es costumbre.</Rub>
    </>
  );
}
type Idioma = 'la' | 'ambos' | 'es';
const IDIOMAS: [Idioma, string][] = [
  ['la', 'Latín'],
  ['ambos', 'Ambos'],
  ['es', 'Castellano'],
];
function Preces() {
  const [idioma, setIdioma] = useState<Idioma>(() => {
    const v = leer<string>('circulo-preces-lengua', 'la');
    return v === 'ambos' || v === 'es' ? v : 'la';
  });
  const elegir = (v: Idioma) => {
    setIdioma(v);
    guardar('circulo-preces-lengua', v);
  };
  const texto = (l: LineaPreces) =>
    idioma === 'es' ? (
      l.es
    ) : idioma === 'la' ? (
      l.la
    ) : (
      <>
        {l.la}
        <span className="trad">{l.es}</span>
      </>
    );
  return (
    <>
      <div className="tabs2 idioma-preces" role="group" aria-label="Idioma de las Preces">
        {IDIOMAS.map(([v, n]) => (
          <button key={v} type="button" aria-pressed={idioma === v} onClick={() => elegir(v)}>
            {n}
          </button>
        ))}
      </div>
      <p className="serviam">
        {idioma === 'es' ? '¡Te serviré!' : 'Sérviam!'}
        {idioma === 'ambos' && <span>¡Te serviré!</span>}
      </p>
      {PRECES.map((l, i) =>
        l.t === 'v' || l.t === 'r' ? (
          <VR key={i} r={l.t === 'r'}>
            {l.t === 'r' ? <b>{texto(l)}</b> : texto(l)}
          </VR>
        ) : l.t === 'rub' ? (
          <p key={i} className="rub">
            {texto(l)}
          </p>
        ) : (
          <p key={i} className="tx lat">
            {texto(l)}
          </p>
        ),
      )}
      <Orn />
      <p className="om">Final del Círculo</p>
      <div className="cta" style={{ marginTop: 18 }}>
        <a className="btn gold" href="#inicio">
          Volver al inicio
        </a>
      </div>
    </>
  );
}
function QuienDirige({ prep, cambiar, largo }: { prep: Prep; cambiar: (p: Partial<Prep>) => void; largo?: boolean }) {
  return (
    <div className="tabs2" role="group" aria-label="Quién dirige el Círculo">
      <button type="button" aria-pressed={!prep.sacerdote} onClick={() => cambiar({ sacerdote: false })}>
        {largo ? 'No dirige un sacerdote' : 'No es sacerdote'}
      </button>
      <button type="button" aria-pressed={prep.sacerdote} onClick={() => cambiar({ sacerdote: true })}>
        {largo ? 'Dirige un sacerdote' : 'Es sacerdote'}
      </button>
    </div>
  );
}

/* ---------- Notas personales ---------- */

const IcoNota = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />
  </svg>
);
const conTexto = (c?: Record<string, string | number>) =>
  Object.keys(c || {})
    .filter((k) => /^[1-8]$/.test(k) && String(c![k]).trim())
    .sort((a, b) => +a - +b);

// El textarea conserva el desplazamiento y la selección nativos. En pantallas
// táctiles la marca sigue visible cuando el sistema oculta la barra al soltar.
function CampoNotas({ value, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const campo = useRef<HTMLTextAreaElement>(null);
  const marca = useRef<HTMLSpanElement>(null);
  function actualizar() {
    const el = campo.current;
    const barra = marca.current;
    if (!el || !barra) return;
    const recorrido = el.scrollHeight - el.clientHeight;
    barra.hidden = recorrido <= 1;
    if (barra.hidden || !barra.offsetWidth) return;
    const pista = barra.parentElement!.clientHeight - 2 * barra.offsetTop;
    const alto = Math.max(22, pista * el.clientHeight / el.scrollHeight);
    const avance = Math.max(0, Math.min(1, el.scrollTop / recorrido));
    barra.style.height = alto + 'px';
    barra.style.transform = 'translateY(' + (pista - alto) * avance + 'px)';
  }
  useLayoutEffect(actualizar, [value]);
  useLayoutEffect(() => {
    const observador = new ResizeObserver(actualizar);
    observador.observe(campo.current!);
    document.fonts.ready.then(actualizar);
    return () => observador.disconnect();
  }, []);
  return (
    <label className="campo-notas">
      <textarea {...props} ref={campo} value={value} onScroll={actualizar} />
      <span className="barra-notas" ref={marca} aria-hidden="true" />
    </label>
  );
}

function CajaNotas({
  parte,
  fecha,
  setFecha,
  notas,
  escribir,
}: {
  parte: number;
  fecha: string;
  setFecha: (f: string) => void;
  notas: Notas;
  escribir: (parte: number, txt: string) => boolean;
}) {
  const [ok, setOk] = useState('');
  const t = useRef(0);
  return (
    <section className="mis" aria-label="Mis notas de esta parte">
      <h4>
        <IcoNota /> Mis notas
      </h4>
      <div className="fecha">
        <span>Círculo del</span>
        <input
          type="date"
          value={fecha}
          max={hoy()}
          aria-label="Fecha del Círculo"
          onChange={(e) => e.target.value && setFecha(e.target.value)}
        />
      </div>
      <CampoNotas
        key={fecha}
        aria-label="Mis notas"
        placeholder="Escribe aquí lo que quieras recordar de esta parte"
        value={String(notas[fecha]?.[parte] ?? '')}
        onFocus={(e) => {
          const el = e.currentTarget;
          // Espera a que se abra el teclado y deja el recuadro a la vista.
          setTimeout(() => {
            if (document.activeElement === el) el.scrollIntoView({ block: 'nearest' });
          }, 350);
        }}
        onChange={(e) => {
          const bien = escribir(parte, e.target.value);
          setOk(bien ? 'Guardado' : 'No se ha podido guardar en este navegador');
          clearTimeout(t.current);
          t.current = window.setTimeout(() => setOk(''), 1500);
        }}
      />
      <p className="ok" role="status">
        {ok}
      </p>
    </section>
  );
}

function MisNotas({ notas, fecha, empezar, filtro, filtrar }: {
  notas: Notas;
  fecha: string;
  empezar: (f: string) => void;
  filtro: string;
  filtrar: (texto: string) => void;
}) {
  const [nueva, setNueva] = useState(fecha);
  const fechas = Object.keys(notas)
    .filter((f) => conTexto(notas[f]).length)
    .sort()
    .reverse();
  const q = sinTildes(filtro.trim());
  const visibles = fechas.filter(
    (f) => !q || sinTildes(fechaLarga(f) + ' ' + conTexto(notas[f]).map((k) => notas[f][k]).join(' ')).includes(q),
  );
  return (
    <section className="notas-pagina">
      <form className="nuevo" onSubmit={(e) => { e.preventDefault(); empezar(nueva || hoy()); }}>
        <label htmlFor="fecha-nueva-nota">Fecha del Círculo</label>
        <input id="fecha-nueva-nota" type="date" value={nueva} max={hoy()} onChange={(e) => setNueva(e.target.value)} />
        <button className="btn gold" type="submit">Empezar</button>
      </form>
      <div data-buscador="">
      {fechas.length > 0 && (
        <div data-buscador-campo=""><input
          className="buscar"
          type="search"
          enterKeyHint="search"
          placeholder="Buscar en mis notas"
          aria-label="Buscar en mis notas"
          value={filtro}
          onChange={(e) => filtrar(e.target.value)}
        /></div>
      )}
      <div data-buscador-resultados="">
      <h1 className="lh">Notas por fecha</h1>
      {visibles.length ? (
        <div className="list">
          {visibles.map((f) => {
            const total = conTexto(notas[f]).length;
            return <FilaEnlace key={f} href={'#notas/' + f} titulo={fechaLarga(f)}
              icono={<Icono nombre="calendario" />} detalle={<small>{total === 1 ? '1 parte' : total + ' partes'}</small>} />;
          })}
        </div>
      ) : (
        <p className="texto-secundario">
          {fechas.length > 0 ? 'No hay notas que coincidan con la búsqueda.' : 'Las notas que escribas durante el Círculo aparecerán aquí.'}
        </p>
      )}
      </div>
      </div>
    </section>
  );
}

function NotasDelDia({ fecha, registro, seguir, borrar }: {
  fecha: string;
  registro?: Notas[string];
  seguir: (parte: number) => void;
  borrar: () => boolean;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const [aviso, setAviso] = useState('');
  useEffect(() => {
    if (!confirmar) return;
    const t = window.setTimeout(() => setConfirmar(false), 4000);
    return () => clearTimeout(t);
  }, [confirmar]);

  const partes = conTexto(registro).map((k) => ({
    titulo: PARTES[+k - 1].n + '. ' + PARTES[+k - 1].t,
    texto: String(registro![k]).trim(),
    numero: +k,
  }));
  const titulo = fechaLarga(fecha);
  async function copiar() {
    try {
      const texto = ['Círculo de estudios · ' + titulo, ...partes.map((p) => p.titulo + '\n' + p.texto)].join('\n\n');
      await navigator.clipboard.writeText(texto);
      setAviso('Notas copiadas');
    } catch {
      setAviso('No se han podido copiar las notas.');
    }
  }

  return (
    <section className="notas-pagina">
      <h1 className="titulo-pagina">{titulo}</h1>
      {partes.length > 0 ? (
        <>
          <div className="list">
            {partes.map((p) => (
              <article className="nota-por-parte" key={p.numero}>
                <h2>{p.titulo}</h2>
                <p>{p.texto}</p>
              </article>
            ))}
          </div>
          <div className="acc">
            <button type="button" className="gold" onClick={() => seguir(partes[partes.length - 1].numero)}>
              Seguir escribiendo
            </button>
            <button type="button" onClick={copiar}>Copiar</button>
            <button type="button" className="rojo" onClick={() => {
              if (!confirmar) setConfirmar(true);
              else if (!borrar()) setAviso('No se han podido borrar las notas.');
            }}>
              {confirmar ? '¿Seguro? Pulsa otra vez' : 'Borrar'}
            </button>
          </div>
          {aviso && <p className="texto-secundario" role="status">{aviso}</p>}
        </>
      ) : <p className="texto-secundario">No hay notas guardadas para esta fecha.</p>}
    </section>
  );
}

/* ---------- Preparar ---------- */

const RUTA_PREPARAR_EXAMEN = 'preparar/examen';

function Preparar({ prep, cambiar, preguntas }: ConPreguntas) {
  const activas = preguntasActivas(preguntas, prep.omitir).length;
  return (
    <section className="preparacion">
      <h1 className="lh">Quién dirige</h1>
      <QuienDirige prep={prep} cambiar={cambiar} />

      <h2 className="lh">Notas por parte</h2>
      <div className="list">
        {PARTES_PREPARABLES.map((p) => (
          <FilaEnlace key={p.nota} href={'#preparar/' + p.nota} titulo={p.t} icono={p.n}
            detalle={prep.notas[p.nota]?.trim() ? <small className="detalle-acento">Notas preparadas</small> : undefined} />
        ))}
      </div>

      <h2 className="lh">Examen</h2>
      <div className="list">
        <FilaEnlace href={'#' + RUTA_PREPARAR_EXAMEN} titulo="Preguntas de este Círculo" icono="V"
          detalle={<small>{activas} de {preguntas.length} seleccionadas</small>} />
        <FilaEnlace href="#preguntas" titulo="Gestionar preguntas" icono={<Icono nombre="nota" />} />
      </div>
      <div className="acc">
        <a className="btn gold" href="#parte-1">Empezar el Círculo</a>
        <button className="rojo" type="button" onClick={() => cambiar({ notas: {}, comentarios: {} })}>
          Borrar notas de preparación
        </button>
      </div>
    </section>
  );
}

function PrepararNota({ parte, prep, cambiar }: { parte: PartePreparada; prep: Prep; cambiar: ConPreguntas['cambiar'] }) {
  return (
    <section className="preparacion">
      <p className="rotulo-pagina">Parte {parte.n}</p>
      <h1 className="titulo-pagina">{parte.t}</h1>
      {parte.s && <p className="texto-secundario">{parte.s}</p>}
      <CampoNotas
        aria-label="Notas de preparación"
        placeholder="Ideas, citas o referencias para esta parte"
        value={prep.notas[parte.nota] || ''}
        onChange={(e) => cambiar({ notas: { ...prep.notas, [parte.nota]: e.target.value } })}
      />
      <p className="texto-secundario">Las notas se guardan en este dispositivo.</p>
    </section>
  );
}

function PrepararExamen({ prep, cambiar, preguntas }: ConPreguntas) {
  return (
    <section className="preparacion">
      <p className="rotulo-pagina">Parte V</p>
      <h1 className="titulo-pagina">Preguntas de este Círculo</h1>
      <p className="texto-secundario">Desmarca las preguntas que quieras omitir. Puedes añadir un comentario a cada pregunta seleccionada.</p>
      {preguntas.length ? (
        <>
          <div className="list">
            {preguntas.map(({ id: n, texto }, i) => {
              const off = prep.omitir.includes(n);
              return (
                <div className={'chk' + (off ? ' off' : '')} key={n}>
                  <label className="chk-fila">
                    <input type="checkbox" checked={!off}
                      onChange={(e) =>
                        cambiar({ omitir: e.target.checked ? prep.omitir.filter((x) => x !== n) : [...prep.omitir, n] })
                      } />
                    <span><b>{i + 1}.</b> {texto}</span>
                  </label>
                  {!off && (
                    <input
                      className="qc"
                      placeholder="Comentario (opcional)"
                      aria-label={'Comentario de la pregunta ' + (i + 1)}
                      value={prep.comentarios[n] || ''}
                      onChange={(e) => cambiar({ comentarios: { ...prep.comentarios, [n]: e.target.value } })}
                    />
                  )}
                </div>
              );
            })}
          </div>
          <div className="acc">
            <button type="button" onClick={() => cambiar({ omitir: [] })}>Marcar todas</button>
          </div>
        </>
      ) : <p className="texto-secundario">El examen no tiene preguntas.</p>}
    </section>
  );
}

/* ---------- Portada ---------- */

function Inicio({ prep, preguntas, empezarHoy, conUbicacion }: {
  prep: Prep;
  preguntas: Preguntas;
  empezarHoy: () => void;
  conUbicacion: boolean;
}) {
  const fecha = hoy();
  return (
    <>
      <section className="portada" aria-labelledby="titulo-portada">
        <time dateTime={fecha}>{fechaLarga(fecha, false)}</time>
        <h1 id="titulo-portada">Círculo de hoy</h1>
        {conUbicacion && (
          <div className="zona-activa" role="status">
            <Icono nombre="ubicacion" />
            <span className="con-zona">{document.documentElement.dataset.centro || 'Dentro de la zona'}</span>
            <span className="sin-zona">Acceso libre</span>
          </div>
        )}
        <div className="acciones-portada">
          <a className="empezar-circulo" href="#parte-1" onClick={empezarHoy}>
            <Icono nombre="libro" />
            <span>Empezar el Círculo</span>
            <Icono nombre="avanzar" />
          </a>
          <a className="preparar-circulo" href="#preparar" aria-label="Preparar el Círculo" title="Preparar el Círculo">
            <Icono nombre="nota" />
          </a>
        </div>
      </section>
      <div className="list evangelio-hoy">
        <FilaEnlace href="#parte-2" onClick={empezarHoy} titulo="Evangelio del día" icono="II" />
      </div>
      <h2 className="lh">Partes del Círculo</h2>
      <div className="list">
        {PARTES.map((p, i) => (
          <FilaEnlace key={p.n} href={'#parte-' + (i + 1)} titulo={p.t} icono={p.n} onClick={i === 1 ? empezarHoy : undefined}
            detalle={<>
              {p.n === 'V' ? <small>{subtituloExamen(preguntas)}</small> : p.s && <small>{p.s}</small>}
              {p.p && (
                <small className="pos">
                  {p.p === 'De pie' ? <Pie /> : <Rodillas />} {p.p}
                </small>
              )}
              {p.nota && prep.notas[p.nota] && <small className="detalle-acento">Notas preparadas</small>}
            </>} />
        ))}
      </div>
      <p className="foot">
        Texto del guion: Apud Collegii Romani Sanctæ Crucis · Copyright © Prælatura Sanctæ Crucis et Operis Dei, 2019 (pro
        manuscripto).
      </p>
    </>
  );
}

/* ---------- Marca de la cabecera ---------- */

// En horizontal, como el Misal y Oraciones: símbolo de la pantalla de arranque y nombre.
const Marca = () => (
  <div className="marca" aria-label="Círculo de estudios">
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" strokeWidth="9" />
      <path d="M50 31v40M38 45h24" fill="none" stroke="var(--oro-simbolo)" strokeWidth="8.5" strokeLinecap="round" />
    </svg>
    <span>
      Círculo <strong>de estudios</strong>
    </span>
  </div>
);

/* ---------- Aplicación ---------- */

const esGestor = (h: string) => /^preguntas(?:\/(?:nueva|[1-9]\d*))?$/.test(h);
const esParte = (h: string) => /^parte-[1-8]$/.test(h);
const parteDePreparacion = (h: string) => PARTES_PREPARABLES.find((p) => h === 'preparar/' + p.nota);
const secciones = ['inicio', 'parte-5', 'notas', 'preparar', 'ajustes'];

function fechaDeNotas(h: string) {
  const fecha = /^notas\/(\d{4}-\d\d-\d\d)$/.exec(h)?.[1];
  if (!fecha) return;
  const dia = new Date(fecha + 'T12:00:00Z');
  if (!Number.isNaN(dia.getTime()) && dia.toISOString().slice(0, 10) === fecha) return fecha;
}

function leerHash() {
  const h = location.hash.slice(1);
  return secciones.includes(h) || h === 'copias' || esGestor(h) || esParte(h) ||
    h === RUTA_PREPARAR_EXAMEN || parteDePreparacion(h) || fechaDeNotas(h) ? h : 'inicio';
}
function ordenPantalla(h: string) {
  if (esGestor(h)) return h === 'preguntas' ? 13 : 14;
  const parte = h.match(/^parte-([1-8])$/);
  if (parte) return +parte[1];
  if (h === 'copias') return 19;
  if (h === 'ajustes') return 18;
  if (h === 'preparar') return 12;
  if (h === RUTA_PREPARAR_EXAMEN || parteDePreparacion(h)) return 13;
  if (fechaDeNotas(h)) return 11;
  return h === 'notas' ? 10 : 0;
}

function sentidoPantalla(desde: string, hasta: string) {
  if (esParte(desde) && esParte(hasta)) return ordenPantalla(desde) < ordenPantalla(hasta) ? 'forward' : 'back';
  if (secciones.includes(desde) && secciones.includes(hasta)) return 'tab';
  return ordenPantalla(desde) < ordenPantalla(hasta) ? 'forward' : 'back';
}

// La transición pertenece a la navegación. Abrir Aa no debe reiniciar la animación de la lectura.
function useHash() {
  const [vista, setVista] = useState(leerHash);
  useEffect(() => {
    const f = () => setVista(leerHash());
    addEventListener('hashchange', f);
    return () => removeEventListener('hashchange', f);
  }, []);
  return vista;
}

function App({ conUbicacion }: { conUbicacion: boolean }) {
  const h = useHash();
  const [prep, setPrep] = useState(inicialPrep);
  const [preguntas, setPreguntas] = useState<Preguntas>(() => examenLocal(original));
  useEffect(() => observarExamen(setPreguntas), []);
  const [notas, setNotas] = useState<Notas>(() => leer<Notas>(KEYN, {}));
  const [filtroNotas, setFiltroNotas] = useState('');
  const [copias] = useState(() => copiasCirculo(KEY, KEYN, inicialPrep,
    (d: { prep: Prep; notas: Notas; preguntas?: Preguntas }) => {
      setNotas(d.notas);
      setPrep(d.prep);
      if (d.preguntas) setPreguntas(d.preguntas);
    }, original));
  useEffect(() => {
    const limpiar = copias.iniciar();
    let espera = 0;
    // Agrupar las pulsaciones de un mismo texto y completar la copia al salir.
    function completar() {
      clearTimeout(espera);
      espera = 0;
      void copias.automatica();
    }
    function alGuardar() {
      clearTimeout(espera);
      espera = window.setTimeout(completar, 550);
    }
    function alSalir() { if (espera) completar(); }
    window.addEventListener('circulo-guardado', alGuardar);
    window.addEventListener('hashchange', alSalir);
    document.addEventListener('visibilitychange', alSalir);
    return () => {
      limpiar();
      clearTimeout(espera);
      window.removeEventListener('circulo-guardado', alGuardar);
      window.removeEventListener('hashchange', alSalir);
      document.removeEventListener('visibilitychange', alSalir);
    };
  }, [copias]);
  const [fecha, setFechaS] = useState(() => {
    try {
      return sessionStorage.getItem('circulo-sesion') === hoy()
        ? sessionStorage.getItem('circulo-fecha') || hoy()
        : hoy();
    } catch {
      return hoy();
    }
  });
  const [panel, setPanel] = useState<'aa' | 'interlineado' | 'instalar' | null>(null);
  useEffect(() => {
    if (!conUbicacion) return;
    const raiz = document.getElementById('root')!;
    const cubrir = () => setPanel(null);
    raiz.addEventListener('zona-oculta', cubrir);
    return () => raiz.removeEventListener('zona-oculta', cubrir);
  }, [conUbicacion]);
  const cabecera = useRef<HTMLElement>(null);
  const vista = useRef<HTMLDivElement>(null);
  const claveVista = esGestor(h) ? 'preguntas' : h;
  usePaso(vista, claveVista, sentidoPantalla);

  const cambiar = (p: Partial<Prep>) =>
    setPrep((viejo) => {
      const nuevo = { ...viejo, ...p };
      guardar(KEY, nuevo);
      return nuevo;
    });
  const ajusteMenus = useAjusteMenus(prep.desenfoque !== false, (desenfoque) => cambiar({ desenfoque }));
  const cerrar = () => setPanel(null);
  const abrirCopias = () => {
    cerrar();
    location.hash = 'copias';
  };
  const setFecha = (f: string) => {
    setFechaS(f);
    try {
      sessionStorage.setItem('circulo-fecha', f);
      sessionStorage.setItem('circulo-sesion', hoy());
    } catch {}
  };
  const escribir = (parte: number, txt: string) => {
    const nuevo = { ...notas, [fecha]: { ...(notas[fecha] || {}), [parte]: txt, cambiado: Date.now() } };
    setNotas(nuevo);
    return guardar(KEYN, nuevo);
  };

  // Tema, tamaño y color de la barra del sistema.
  // «Auto» sigue el modo claro u oscuro del iPhone.
  const oscuro = useOscuro();
  const fondo: Fondo = prep.tema === 'auto' ? (oscuro ? 'noche' : 'blanco') : prep.tema;
  useLayoutEffect(() => {
    const raiz = document.documentElement;
    raiz.dataset.tema = fondo;
    raiz.classList.remove('blanco', 'claro', 'noche');
    raiz.classList.add(fondo);
    raiz.classList.toggle('just', prep.alinear !== 'left');
    raiz.style.setProperty('--fs', prep.fs + 'px');
    raiz.style.setProperty('--interlineado', String(prep.interlineado ?? 1.62));
    const cielo = getComputedStyle(raiz).getPropertyValue('--cielo').trim();
    if (cielo) document.querySelector('meta[name=theme-color]')?.setAttribute('content', cielo);
    document.querySelector('meta[name=color-scheme]')?.setAttribute('content', fondo === 'noche' ? 'dark' : 'light');
  }, [fondo, prep.fs, prep.alinear, prep.interlineado]);

  // Solo la barra fija reserva espacio encima de la lectura.
  useLayoutEffect(() => {
    const el = cabecera.current!;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--hh', el.offsetHeight + 'px'));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    setPanel(null);
    window.scrollTo(0, 0);
  }, [h]);

  const m = h.match(/^parte-([1-8])$/);
  const actual = m ? +m[1] - 1 : -1;

  // Flechas del teclado para pasar de parte.
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (actual < 0 || document.getElementById('root')?.hidden || document.querySelector('dialog[open]') ||
        (e.target as Element).matches?.('textarea,input,select,[contenteditable]')) return;
      if (e.key === 'ArrowRight') location.hash = actual < 7 ? 'parte-' + (actual + 2) : 'inicio';
      if (e.key === 'ArrowLeft' && actual > 0) location.hash = 'parte-' + actual;
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [actual]);

  const enInicio = h === 'inicio';
  const gestion = esGestor(h);
  const partePreparada = parteDePreparacion(h);
  const examenPreparado = h === RUTA_PREPARAR_EXAMEN;
  const preparando = !!partePreparada || examenPreparado;
  const fechaNota = fechaDeNotas(h);
  const destino = gestion && h !== 'preguntas' ? 'preguntas' : gestion || preparando ? 'preparar' :
    fechaNota ? 'notas' : h === 'copias' ? 'ajustes' : 'inicio';
  const tituloPantalla: Record<string, string> = {
    preparar: 'Preparar', preguntas: 'Preguntas', notas: 'Mis notas', copias: 'Copias de seguridad', ajustes: 'Ajustes',
  };
  const titulo = gestion || examenPreparado ? 'Preguntas' : partePreparada ? partePreparada.t :
    actual >= 0 ? PARTES[actual].t : fechaNota ? 'Mis notas' : tituloPantalla[h] || '';
  useEffect(() => {
    document.title = (titulo ? titulo + ' · ' : '') + 'Círculo de estudios';
  }, [titulo]);
  const tab = gestion || preparando ? 'preparar' : fechaNota ? 'notas' : h === 'copias' ? 'ajustes' :
    secciones.includes(h) ? h : 'inicio';
  const tamanoAa = Math.max(18, Math.min(31, Math.round(prep.fs)));

  let contenido: ReactNode;
  if (actual >= 0) {
    const p = PARTES[actual];
    const n = actual + 1;
    contenido = (
      <section className="parte">
        <p className="kk">PARTE {p.n}</p>
        <h1>{p.t}</h1>
        <Orn />
        {n === 1 && <Invocacion />}
        {n === 3 && <PlanDeVida />}
        {n === 5 && <Examen preguntas={preguntas} prep={prep} cambiar={cambiar} />}
        {n === 8 && <Preces />}
        {n === 2 && <Evangelio key={fecha} fecha={fecha} rotulo={fechaLarga(fecha)} />}
        {n === 4 && (
          <NotaDirector
            clave="norma"
            titulo="Comentario de alguna Norma o Costumbre, o de algún aspecto del espíritu de la Obra"
            prep={prep}
          />
        )}
        {n === 6 && (
          <NotaDirector clave="lectura" titulo="Lectura y comentario de algún libro espiritual o charla" prep={prep} />
        )}
        {n === 7 && <NotaDirector clave="asuntos" titulo="Charla sobre asuntos de la Obra" prep={prep} />}
        {CON_NOTAS.includes(n) && (
          <CajaNotas parte={n} fecha={fecha} setFecha={setFecha} notas={notas} escribir={escribir} />
        )}
        {n === 2 && <NotaDirector clave="evangelio" titulo="Comentario del Evangelio" prep={prep} />}
      </section>
    );
  } else if (h === 'preparar') contenido = <Preparar preguntas={preguntas} prep={prep} cambiar={cambiar} />;
  else if (partePreparada) contenido = <PrepararNota parte={partePreparada} prep={prep} cambiar={cambiar} />;
  else if (examenPreparado) contenido = <PrepararExamen preguntas={preguntas} prep={prep} cambiar={cambiar} />;
  else if (gestion) contenido = <GestorPreguntas ruta={h} preguntas={preguntas} actualizar={setPreguntas} />;
  else if (h === 'notas')
    contenido = (
      <MisNotas
        notas={notas}
        fecha={fecha}
        filtro={filtroNotas}
        filtrar={setFiltroNotas}
        empezar={(f) => {
          setFecha(f);
          location.hash = 'parte-1';
        }}
      />
    );
  else if (fechaNota) contenido = (
    <NotasDelDia
      fecha={fechaNota}
      registro={notas[fechaNota]}
      seguir={(parte) => {
        setFecha(fechaNota);
        location.hash = 'parte-' + parte;
      }}
      borrar={() => {
        const nuevo = { ...notas };
        delete nuevo[fechaNota];
        if (!guardar(KEYN, nuevo)) return false;
        setNotas(nuevo);
        location.replace('#notas');
        return true;
      }}
    />
  );
  else if (h === 'copias') contenido = (
    <section className="copias-pagina" aria-label="Copias de seguridad">
      <Copias servicio={copias} contenido="La copia del día incluye tus preguntas del examen, tus notas, la preparación del Círculo y los ajustes. Guarda el archivo descargado en un lugar privado." />
    </section>
  );
  else if (h === 'ajustes') contenido = (
    <AjustesLectura
      letra={() => setPanel('aa')}
      voz={() => setPanel('interlineado')}
      tituloVoz="Interlineado"
      copias={abrirCopias}
      actualizar={() => void buscarActualizacion(conUbicacion)}
      instalar={() => setPanel('instalar')}
      tituloInstalar={conUbicacion ? 'Instalación y acceso' : undefined}
      version={version}
    >
      {ajusteMenus}
      {conUbicacion && (
        <Grupo titulo="Acceso">
          <Fila icono="candado" texto="Bloquear Círculo" abrir={() => window.dispatchEvent(new Event('zona-cerrar'))} />
        </Grupo>
      )}
    </AjustesLectura>
  );
  else contenido = <Inicio preguntas={preguntas} prep={prep} empezarHoy={() => setFecha(hoy())} conUbicacion={conUbicacion} />;

  return (
    <>
      <header className="bar" ref={cabecera}>
        <div className="in">
          {enInicio ? (
            <div className="brand">
              <Marca />
            </div>
          ) : (
            <>
              <a className="back" href={'#' + destino} aria-label={destino === 'inicio' ? 'Volver al inicio' : 'Volver a ' + tituloPantalla[destino]}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M15 5l-7 7 7 7" />
                </svg>
              </a>
              <div className="ht" title={titulo}>{titulo}</div>
            </>
          )}
          <BotonAa abierto={panel === 'aa'} abrir={() => setPanel('aa')} />
        </div>
      </header>
      <main data-vista={h}>
        <div ref={vista} key={claveVista} className="vista">
          {contenido}
        </div>
      </main>
      {actual >= 0 && (
        <nav className="pn" aria-label="Partes del Círculo">
          <button type="button" disabled={actual === 0} onClick={() => (location.hash = 'parte-' + actual)}>
            <Icono nombre="izq" /> Anterior
          </button>
          <span>{PARTES[actual].n} de {PARTES[PARTES.length - 1].n}</span>
          <button type="button" className="next" onClick={() => (location.hash = actual < 7 ? 'parte-' + (actual + 2) : 'inicio')}>
            {actual < 7 ? 'Siguiente' : 'Terminar'} <Icono nombre="der" />
          </button>
        </nav>
      )}
      <MenuCristal className="tabs" aria-label="Secciones" activa={tab}>
        {(
          [
            ['inicio', '#inicio', 'Círculo', 'M21.5 12a9.5 9.5 0 1 1-19 0a9.5 9.5 0 1 1 19 0M12 7.2v9.6M9 10.6h6'],
            ['parte-5', '#parte-5', 'Examen', 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2'],
            ['notas', '#notas', 'Mis notas', 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4'],
            ['preparar', '#preparar', 'Preparar', 'M5 4h10l4 4v12H5zM14 4v5h5M8.5 13h7M8.5 16.5h5'],
            ['ajustes', '#ajustes', 'Ajustes', 'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm8 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0z'],
          ] as const
        ).map(([id, href, nombre, d]) => (
          <a key={id} href={href} className={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} draggable={false}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={d} />
            </svg>
            <span>{nombre}</span>
          </a>
        ))}
      </MenuCristal>
      {panel === 'aa' && (
        <PanelAa
          tamano={tamanoAa}
          fondo={prep.tema}
          justificado={prep.alinear !== 'left'}
          aplicar={(v) => cambiar({
            ...(v.tamano !== tamanoAa ? { fs: v.tamano, tamanoPersonal: true } : {}),
            tema: v.fondo,
            alinear: v.justificado ? 'justify' : 'left',
          })}
          cerrar={cerrar}
          mas={() => setPanel('interlineado')}
          tituloVoz="Interlineado"
          copias={abrirCopias}
        />
      )}
      {panel === 'interlineado' && (
        <Hoja titulo="Interlineado" cerrar={cerrar}>
          <Interlineado valor={prep.interlineado ?? 1.62} cambiar={(interlineado) => cambiar({ interlineado })} />
          <button className="em-principal" type="button" onClick={cerrar}>Listo</button>
        </Hoja>
      )}
      {panel === 'instalar' && (
        <Hoja titulo={conUbicacion ? 'Instalación y acceso' : 'Instalación y uso sin conexión'} cerrar={cerrar}>
          <h3>iPhone y iPad</h3>
          <p className="em-nota">Abre Círculo en Safari, toca Compartir y elige «Añadir a pantalla de inicio».</p>
          <h3>Android</h3>
          <p className="em-nota">Abre Círculo en Chrome y elige «Añadir a pantalla de inicio» desde el menú.</p>
          <h3>{conUbicacion ? 'Comprobación de acceso' : 'Sin conexión'}</h3>
          <p className="em-nota">{conUbicacion
            ? 'Necesitas conexión para consultar los centros y comprobar si tienes acceso.'
            : 'Puedes abrir el guion, las notas y el último Evangelio que hayas consultado. Para cargar el Evangelio de una fecha nueva necesitas conexión.'}</p>
          <button className="em-principal" type="button" onClick={cerrar}>Listo</button>
        </Hoja>
      )}
    </>
  );
}

// Mientras se escribe, las barras de abajo se ocultan: con el teclado abierto tapaban el recuadro.
const escritura = 'textarea, input:is([type="text"], [type="search"], [type="number"], :not([type]))';
function posicionTeclado() {
  const escribiendo = !buscadorAbierto() && !!document.activeElement?.matches(escritura);
  document.body.classList.toggle('escribiendo', escribiendo);
  const desplazamiento = escribiendo ? window.visualViewport?.offsetTop || 0 : 0;
  document.documentElement.style.setProperty('--em-desfase', desplazamiento + 'px');
}
export function montar(conUbicacion = false) {
  const raiz = document.getElementById('root')!;
  document.addEventListener('focusin', posicionTeclado);
  document.addEventListener('focusout', () => requestAnimationFrame(posicionTeclado));
  window.visualViewport?.addEventListener('resize', posicionTeclado);
  window.visualViewport?.addEventListener('scroll', posicionTeclado);

  // Safari ignora user-scalable=no: touch-action evita el doble toque y estos eventos, la pinza.
  for (const t of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(t, (e) => { if (!raiz.hidden) e.preventDefault(); }, { passive: false });
  }
  document.addEventListener('touchmove', (e) => {
    if (!raiz.hidden && e.touches.length > 1) e.preventDefault();
  }, { passive: false });
  document.addEventListener('selectstart', (e) => {
    if (!raiz.hidden && !(e.target as Element).closest?.('textarea,input')) e.preventDefault();
  });

  createRoot(raiz).render(<App conUbicacion={conUbicacion} />);
  vigilarSilabas(raiz);
}
