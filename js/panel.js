// Panel de avance, "Repasar mis errores" y respaldo del progreso.
import { esc, fmt, nodo, fecha, barra, anillo } from "./util.js";
import { resumir, preparacion } from "./progreso.js";
import { TIPOS } from "./ejercicios.js";

export function vistaProgreso(modulos, progreso, nube, rapida, dominio) {
  const lecciones = modulos.flatMap((m) => m.lecciones), ejercicios = modulos.flatMap((m) => m.ejercicios);
  const t = resumir(progreso, lecciones, ejercicios);
  const pendientes = [...ejercicios, ...modulos.flatMap((m) => m.examen), ...rapida.ejercicios].filter((e) => progreso.ejercicio(e.id)?.pendiente).length;
  const el = nodo(`<div>
    <h1 tabindex="-1">Mi avance</h1><p><a href="#/plan">Ver mi plan diario</a></p>
    <section><h2>Sincronizar entre dispositivos</h2><div class="cuenta"></div></section>
    <dl class="cifras">
      <div><dt>Lecciones vistas</dt><dd>${t.vistas} <small>de ${t.lecciones}</small></dd></div>
      <div><dt>Ejercicios resueltos</dt><dd>${t.resueltos} <small>de ${t.ejercicios}</small></dd></div>
      <div><dt>Puntaje promedio</dt><dd>${t.puntaje ?? "–"}${t.puntaje === null ? "" : " <small>de 100</small>"}</dd></div>
      <div><dt>Errores por repasar</dt><dd>${pendientes}</dd></div>
      <div><dt>Racha</dt><dd>${progreso.racha()} <small>${progreso.racha() === 1 ? "día" : "días"}</small></dd></div>
    </dl>
    ${modulos.map((m) => `<section><h2>${esc(m.titulo)}</h2><div class="anillos">${anillo(resumir(progreso, m.lecciones, m.ejercicios).avance, "Lo entiendo", "entender")}${anillo(preparacion(progreso, m.examen), "Listo para el examen", "examen")}</div><div class="tabla" tabindex="0" role="region" aria-label="Avance por tema"><table class="avance">
      <thead><tr><th scope="col">Tema</th><th scope="col">Avance</th><th scope="col">Ejercicios</th><th scope="col">Examen</th><th scope="col">Puntaje</th><th scope="col">Último repaso</th></tr></thead>
      <tbody>${m.lecciones.map((l) => {
        const r = resumir(progreso, [l], m.ejercicios.filter((e) => e.leccion === l.id));
        return `<tr><th scope="row"><a href="#/leccion/${m.id}/${l.id}">${esc(l.titulo)}</a></th><td>${barra(r.avance, `Avance de ${l.titulo}`)} ${r.avance} %</td><td>${r.resueltos} de ${r.ejercicios}</td><td>${preparacion(progreso, m.examen.filter((e) => e.leccion === l.id))} %</td><td>${r.puntaje ?? "–"}</td><td>${fecha(r.ultimo)}</td></tr>`;
      }).join("")}</tbody></table></div></section>`).join("")}
    <section><h2>Práctica rápida</h2><dl class="cifras">
      ${rapida.lecciones.map((l) => { const r = resumir(progreso, [], rapida.ejercicios.filter((e) => e.leccion === l.id)); return `<div><dt><a href="#/${l.id}">${esc(l.titulo)}</a></dt><dd>${r.resueltos} <small>de ${r.ejercicios}</small></dd></div>`; }).join("")}
      <div><dt><a href="#/autoevaluacion">Autoevaluación</a></dt><dd>${dominio} <small>%</small></dd></div></dl></section>
    <section><h2>Respaldo</h2>
      <p>Descarga tu progreso en un archivo JSON o recupéralo en otro dispositivo. Al importar se combina con lo que ya tienes.</p>
      <div class="acciones"><button type="button" data-r="exportar">Exportar progreso</button>
        <button type="button" data-r="importar">Importar progreso</button><input type="file" accept=".json,application/json" hidden>
        <button type="button" class="peligro" data-r="borrar">Borrar progreso</button></div>
      <p class="aviso-respaldo" role="status"></p></section>
  </div>`);
  dibujarCuenta(el.querySelector(".cuenta"), nube);
  return el;
}

const ESTADOS = {
  "sin-configurar": "La sincronización aún no está configurada. Tu avance se guarda en este dispositivo.",
  cargando: "Conectando…",
  "sin-sesion": "Inicia sesión para continuar en otro dispositivo donde te quedaste aquí.",
  sincronizando: "Sincronizando…",
  sincronizado: "Tu avance está guardado en la nube.",
  "sin-conexion": "Sin conexión. Tu avance se guarda aquí y se sincronizará cuando vuelva internet.",
  error: "Hubo un problema al sincronizar.",
};
export function dibujarCuenta(caja, nube) {
  const u = nube.usuario;
  caja.innerHTML = `${u ? `<p>Sesión de <strong>${esc(u.displayName || u.email)}</strong></p>` : ""}
    <p>${esc(ESTADOS[nube.estado])}</p>${nube.error ? `<p class="mal">${esc(nube.error)}</p>` : ""}
    <div class="acciones">${u ? '<button type="button" data-n="sincronizar">Sincronizar ahora</button><button type="button" data-n="salir">Cerrar sesión</button>'
    : nube.estado === "sin-sesion" ? '<button type="button" class="principal" data-n="entrar">Iniciar sesión con Google</button>' : ""}</div>`;
  caja.onclick = (ev) => { const a = ev.target.closest("[data-n]")?.dataset.n; if (a) nube[a](); };
}

export function conectarRespaldo(el, progreso, alTerminar) {
  const archivo = el.querySelector("input[type=file]"), aviso = el.querySelector(".aviso-respaldo");
  el.querySelector('[data-r="exportar"]').onclick = () => {
    const url = URL.createObjectURL(new Blob([progreso.exportar()], { type: "application/json" }));
    const a = nodo(`<a href="${url}" download="progreso-ace-${new Date().toISOString().slice(0, 10)}.json"></a>`);
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    aviso.textContent = "Progreso exportado.";
  };
  el.querySelector('[data-r="importar"]').onclick = () => archivo.click();
  archivo.onchange = async () => {
    const f = archivo.files[0];
    if (!f) return;
    try {
      if (f.size > 5e6) throw new Error("El archivo es demasiado grande para ser un progreso de esta página.");
      const r = progreso.importar(await f.text());
      alTerminar(`Progreso importado: ${r.lecciones + r.ejercicios} registros.`);
    } catch (e) { aviso.textContent = e.message; }
    archivo.value = "";
  };
  el.querySelector('[data-r="borrar"]').onclick = () => {
    if (!confirm(`¿Borrar todo tu progreso${progreso.cuenta ? " en este dispositivo y en la nube" : ""}? Si quieres conservar una copia, expórtalo antes.`)) return;
    progreso.reiniciar();
    alTerminar("Progreso borrado.");
  };
}

/** Las tarjetas tienen su propia pantalla; lo demás se repasa como ejercicio. */
export const urlRepaso = (m, e) => (e.tipo === "tarjeta" ? `#/tarjetas/${e.id}` : `#/repaso/${m.id}/${e.id}`);

export const MAX_HOY = 15;
/** Lo que conviene repasar: errores primero y después lo que toca refrescar hoy. */
export function colaRepaso(modulos, progreso) {
  const filas = modulos.flatMap((m) => m.ejercicios.map((e) => ({ m, e, r: progreso.ejercicio(e.id), l: m.lecciones.find((l) => l.id === e.leccion) })));
  const hoy = filas.filter(({ e }) => progreso.toca(e.id)).sort((a, b) => a.r.proximo - b.r.proximo);
  return { errores: filas.filter(({ r }) => r?.pendiente).sort((a, b) => a.r.fecha - b.r.fecha), hoy: hoy.slice(0, MAX_HOY), total: hoy.length };
}

export function vistaErrores(modulos, progreso) {
  const { errores, hoy, total } = colaRepaso(modulos, progreso), primero = errores[0] ?? hoy[0];
  const fila = ({ m, e, r, l }) => {
    const ultima = r.pendiente && r.historial.filter((h) => !h.ok).at(-1);
    return `<li><a href="${urlRepaso(m, e)}">${fmt(e.titulo)}</a><p class="nota">${esc(TIPOS[e.tipo])}. ${esc(l.titulo)}. ${fecha(r.fecha)}.${r.errores ? ` ${r.errores === 1 ? "1 error" : `${r.errores} errores`}.` : ""}</p>
      ${ultima && !["ordenar", "tarjeta"].includes(e.tipo) ? `<p>Tu última respuesta: ${["comando", "fichas"].includes(e.tipo) ? `<code>${esc(ultima.respuesta)}</code>` : fmt(ultima.respuesta)}</p>` : ""}</li>`;
  };
  return nodo(`<div><h1 tabindex="-1">Repaso</h1>
    ${primero ? `<p><a class="boton principal" href="${urlRepaso(primero.m, primero.e)}">Empezar repaso</a></p>` : ""}
    <section><h2>Repasar mis errores</h2>${errores.length
    ? `<p>${errores.length === 1 ? "Tienes 1 pendiente." : `Tienes ${errores.length} pendientes, del más antiguo al más reciente.`} Cada uno sale de la lista cuando lo resuelves.</p><ul class="errores">${errores.map(fila).join("")}</ul>`
    : "<p>No tienes errores pendientes. Cuando falles algo o veas su solución, aparecerá aquí hasta que lo resuelvas.</p>"}</section>
    <section><h2>Refrescar hoy</h2>${hoy.length
    ? `<p>Ya los resolviste. Repetirlos ahora ayuda a que no se te olviden.${total > hoy.length ? ` Te mostramos ${hoy.length} de ${total}.` : ""}</p><ul class="errores">${hoy.map(fila).join("")}</ul>`
    : "<p>No hay nada para hoy. Lo que resuelvas volverá después de 1, 3, 7, 14 y 30 días.</p>"}</section>
    ${primero ? "" : '<p><a class="boton principal" href="#/">Ir a los módulos</a></p>'}</div>`);
}
