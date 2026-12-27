// Desde la raíz: npm ci --prefix fuente && node pruebas/ubicacion/desarrollo/construir.mjs
// Se compila directamente desde las fuentes del Círculo. Nunca se ejecuta la
// configuración de producción, porque esa escribe en react/ y vacía la carpeta.
import { build } from '../../../fuente/node_modules/vite/dist/node/index.js';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { generarServicios } from './servicios.mjs';
import { resolve, relative } from 'node:path';

const dir = fileURLToPath(new URL('../', import.meta.url));
const repo = resolve(dir, '../..');
const fuente = resolve(repo, 'fuente');
const destino = resolve(dir, 'app');
const entrada = resolve(dir, 'desarrollo/entrada.ts');

await build({
  configFile: false,
  root: fuente,
  publicDir: false,
  base: './',
  plugins: [
    {
      name: 'circulo-pruebas',
      enforce: 'pre',
      transform(texto, id) {
        const ruta = relative(repo, id).replaceAll('\\', '/');
        if (!/^(?:examen\.js|evangelio\.js|fuente\/src\/[^/]+\.[jt]sx?)$/.test(ruta)) return;
        // Conservar las claves, las copias y los eventos de la edición con ubicación.
        // Limitar el prefijo a literales para que las dos compilaciones compartan el CSS.
        return { code: texto.replace(/(['"])circulo-/g, '$1prueba-geo-circulo-'), map: null };
      },
    },
  ],
  build: {
    outDir: destino,
    emptyOutDir: true,
    target: ['es2022', 'safari16'],
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    rollupOptions: {
      input: entrada,
      preserveEntrySignatures: 'strict',
      output: {
        entryFileNames: 'circulo.js',
        assetFileNames: '[name][extname]',
      },
    },
  },
});
// Reutilizar la protección de iOS de la app habitual en las tres pantallas.
// El HTML de acceso y el de Administración cargan estos recursos antes de React.
for (const fichero of ['borde-ios.css', 'borde-ios.js']) {
  writeFileSync(resolve(destino, fichero), readFileSync(resolve(fuente, 'src', fichero)));
}

// Actualizar también las dos versiones instalables tras compilar React.
generarServicios();
