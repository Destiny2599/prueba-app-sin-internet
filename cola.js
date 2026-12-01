/**
 * Cola de envíos guardada en el celular (IndexedDB).
 *
 * La usan la página (index.html) y el service worker (sw.js), para que los
 * dos manden los pendientes de la misma forma. Cada registro se guarda aquí
 * ANTES de intentar subirlo, así no se pierde si se cierra el navegador.
 */

// Datos de la Web App de Apps Script (receptor). La clave no es seguridad
// fuerte: queda visible en la página. Solo evita escrituras por accidente.
const URL_RECEPTOR = 'https://script.google.com/macros/s/AKfycbz9SNVVGenshxRVMvAnwslvQVMxBwUEFUppfBxHmPso-xT4ue91qouULDzaxfj1hT-b/exec';
const CLAVE = '088c06f6-96db-4cc1-99c9-faaebc1c188d';

const BD_NOMBRE = 'prueba-sin-internet';
const BD_TABLA = 'registros';

/** Abre (o crea la primera vez) la base de datos del navegador. */
function abrirBD() {
  return new Promise((resolver, fallar) => {
    const pedido = indexedDB.open(BD_NOMBRE, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore(BD_TABLA, { keyPath: 'id' });
    pedido.onsuccess = () => resolver(pedido.result);
    pedido.onerror = () => fallar(pedido.error);
  });
}

/** Guarda o actualiza un registro. */
async function guardarRegistro(registro) {
  const bd = await abrirBD();
  return new Promise((resolver, fallar) => {
    const tx = bd.transaction(BD_TABLA, 'readwrite');
    tx.objectStore(BD_TABLA).put(registro);
    tx.oncomplete = () => resolver();
    tx.onerror = () => fallar(tx.error);
  });
}

/** Devuelve todos los registros, del más nuevo al más viejo. */
async function listarRegistros() {
  const bd = await abrirBD();
  return new Promise((resolver, fallar) => {
    const pedido = bd.transaction(BD_TABLA).objectStore(BD_TABLA).getAll();
    pedido.onsuccess = () => resolver(pedido.result.sort((a, b) => b.fechaCelular.localeCompare(a.fechaCelular)));
    pedido.onerror = () => fallar(pedido.error);
  });
}

/**
 * Intenta subir cada registro pendiente. Si uno falla (sin red, error del
 * servidor), queda pendiente para el siguiente intento.
 * Devuelve cuántos quedaron pendientes.
 */
async function enviarPendientes() {
  const pendientes = (await listarRegistros()).filter(r => r.estado === 'pendiente');
  let quedan = 0;
  for (const r of pendientes) {
    try {
      const respuesta = await fetch(URL_RECEPTOR, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' }, // evita la consulta previa de CORS
        body: JSON.stringify({ clave: CLAVE, id: r.id, texto: r.texto, fechaCelular: r.fechaCelular })
      });
      const resultado = await respuesta.json();
      if (!resultado.ok) throw new Error(resultado.error);
      r.estado = 'enviado';
      r.error = '';
    } catch (err) {
      r.error = err.message;
      quedan++;
    }
    r.intentos = (r.intentos || 0) + 1;
    await guardarRegistro(r);
  }
  return quedan;
}
