// Arranque y navegación. Las pantallas se eligen con la parte de la dirección después de "#".
import { cargarIndice, cargarModulo, cargarDisponibles, cargarRepasables } from "./contenido.js";
import { Progreso, resumir, preparacion } from "./progreso.js";
import { Nube } from "./nube.js";
import { dibujarBloques } from "./lecciones.js";
import { dibujarEjercicio, TIPOS } from "./ejercicios.js";
import { vistaProgreso, vistaErrores, urlRepaso, colaRepaso, conectarRespaldo } from "./panel.js";
import { montarCuenta } from "./cuenta.js";
import { montarTema } from "./tema.js";
import { RUTAS_RAPIDAS, dominio } from "./rapida.js";
import { examen, dibujarPregunta } from "./examen.js";
import { calcularPlan, tarjetaHoy, vistaPlan } from "./plan.js";
import { esc, fmt, nodo, barra, anillo, fecha } from "./util.js";

const almacen = (() => {
  try { localStorage.setItem("ace.prueba", "1"); localStorage.removeItem("ace.prueba"); return localStorage; }
  catch { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), temporal: true }; }
})();
const progreso = new Progreso(almacen);
const contenedor = document.getElementById("contenido");
const nube = new Nube(progreso, () => dibujarCuenta());
const dibujarCuenta = montarCuenta(nube);
montarTema(almacen);

/** Módulos del índice; los publicados traen además sus lecciones. */
async function datosPlan() {
  const [indice, repasables] = await Promise.all([cargarIndice(), cargarRepasables()]), porId = new Map(repasables.map((m) => [m.id, m]));
  const cola = colaRepaso(repasables, progreso);
  return { modulos: indice.modulos.map((m) => porId.get(m.id) ?? m), porRepasar: cola.errores.length + cola.hoy.length };
}
async function plan() {
  const { modulos, porRepasar } = await datosPlan();
  return vistaPlan(progreso, modulos, porRepasar, navegar);
}

async function inicio() {
  const [indice, modulos] = await Promise.all([cargarIndice(), cargarDisponibles()]);
  const p = await datosPlan(), porId = new Map(modulos.map((m) => [m.id, m]));
  const siguiente = modulos.flatMap((m) => m.lecciones.map((l) => ({ m, l }))).find(({ l }) => !progreso.leccion(l.id)?.vista);
  const lecciones = modulos.flatMap((m) => m.lecciones), entiendo = resumir(progreso, lecciones, modulos.flatMap((m) => m.ejercicios)).avance, listo = preparacion(progreso, modulos.flatMap((m) => m.examen));
  const empezo = Object.keys(progreso.datos.lecciones).length > 0;
  return nodo(`<div>
    <header class="portada"><div><h1 tabindex="-1">Prepárate para el Associate Cloud Engineer</h1>
      <p>Primero entiende cada tema a detalle. Después practica con casos como los del examen.</p>
      ${siguiente ? `<p><a class="boton principal" href="#/leccion/${siguiente.m.id}/${siguiente.l.id}">${empezo ? "Continuar" : "Empezar"}: ${esc(siguiente.l.titulo)}</a></p>` : '<p><a class="boton principal" href="#/errores">Repasar mis errores</a></p>'}</div>
      <div class="anillos">${anillo(entiendo, "Lo entiendo", "entender")}${anillo(listo, "Listo para el examen", "examen")}${modulos.length < indice.modulos.length ? `<p>Cuenta ${modulos.length} de ${indice.modulos.length} módulos. Los demás llegarán después.</p>` : ""}</div>
    </header>
    ${tarjetaHoy(calcularPlan(progreso, p.modulos), p.porRepasar)}
    ${indice.secciones.map((s) => `<section class="seccion ${s.id}"><h2>${esc(s.nombre)} <span class="peso">${s.peso} % del examen</span></h2>
      <ul class="modulos">${indice.modulos.filter((m) => m.seccion === s.id).map((m) => {
        const c = porId.get(m.id);
        if (!c) return `<li class="proximo"><h3>${esc(m.titulo)}</h3><p>${esc(m.descripcion)}</p><p class="nota">Próximamente</p></li>`;
        const r = resumir(progreso, c.lecciones, c.ejercicios);
        return `<li><h3><a href="#/modulo/${m.id}">${esc(m.titulo)}</a></h3><p>${esc(m.descripcion)}</p><p class="doble"><span>Lo entiendo</span>${barra(r.avance, "Lo entiendo")}<span>${r.avance} %</span></p><p class="doble examen"><span>Examen</span>${barra(preparacion(progreso, c.examen), "Listo para el examen")}<span>${preparacion(progreso, c.examen)} %</span></p></li>`;
      }).join("")}</ul></section>`).join("")}
    <section class="seccion"><h2>Sobre el examen</h2><p>${fmt(indice.examen.resumen)}</p><p class="nota">${fmt(indice.examen.fuente)}</p></section>
  </div>`);
}

async function modulo(id) {
  const m = await cargarModulo(id);
  return nodo(`<div>
    <nav class="migas"><a href="#/">Módulos</a></nav>
    <h1 tabindex="-1">${esc(m.titulo)}</h1><p>${esc(m.descripcion)}</p>
    <ul class="modulos dos">
      <li class="modo-entender">${anillo(resumir(progreso, m.lecciones, m.ejercicios).avance, "Lo entiendo", "entender")}<div><h2><a href="#/practica/${id}">Entender a detalle</a></h2><p>${m.ejercicios.length} ejercicios: escribir comandos, completar, ordenar y encontrar fallas, con pistas.</p></div></li>
      <li class="modo-examen">${anillo(preparacion(progreso, m.examen), "Listo para el examen", "examen")}<div><h2><a href="#/examen/${id}">Modo examen</a></h2><p>${m.examen.length} casos para elegir la mejor solución, con explicación de cada opción y minisimulacro.</p></div></li></ul>
    <h2>Lecciones</h2>
    <ol class="estaciones">${m.lecciones.map((l) => {
      const propios = m.ejercicios.filter((e) => e.leccion === l.id), r = resumir(progreso, [l], propios), x = m.examen.filter((e) => e.leccion === l.id);
      return `<li class="${progreso.leccion(l.id)?.vista ? "vista" : ""}"><h2><a href="#/leccion/${id}/${l.id}">${esc(l.titulo)}</a></h2><p>${fmt(l.objetivo)}</p>
        <p class="nota">${progreso.leccion(l.id)?.vista ? "Vista. " : ""}${r.resueltos} de ${r.ejercicios} ejercicios. Examen: ${preparacion(progreso, x)} %.${r.ultimo ? ` Último repaso: ${fecha(r.ultimo)}.` : ""}</p></li>`;
    }).join("")}</ol></div>`);
}

async function leccion(idModulo, id) {
  const m = await cargarModulo(idModulo), i = m.lecciones.findIndex((l) => l.id === id), l = m.lecciones[i];
  if (!l) throw new Error("Esa lección no existe.");
  const n = m.ejercicios.filter((e) => e.leccion === id).length, x = m.examen.filter((e) => e.leccion === id).length, sig = m.lecciones[i + 1];
  const el = nodo(`<div class="leccion">
    <nav class="migas"><a href="#/modulo/${m.id}">${esc(m.titulo)}</a><span>Lección ${i + 1} de ${m.lecciones.length}</span></nav>
    <h1 tabindex="-1">${esc(l.titulo)}</h1><p class="objetivo">${fmt(l.objetivo)}</p>
    <div class="aqui"></div>
    <section class="bloque"><h2>Fuentes oficiales</h2><ul>${l.fuentes.map(([t, u]) => `<li><a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a></li>`).join("")}</ul></section>
    <div class="acciones cierre"><button type="button" class="vista-boton"></button>
      ${n ? `<a class="boton principal" href="#/practica/${m.id}/${id}">Entender a detalle (${n})</a>` : ""}
      ${x ? `<a class="boton boton-examen" href="#/examen/${m.id}/practica/${id}">Quiz tipo examen (${x})</a>` : ""}
      ${sig ? `<a class="boton" href="#/leccion/${m.id}/${sig.id}">Siguiente: ${esc(sig.titulo)}</a>` : ""}</div></div>`);
  el.querySelector(".aqui").replaceWith(dibujarBloques(l.bloques));
  const b = el.querySelector(".vista-boton");
  const pintar = () => { const v = !!progreso.leccion(id)?.vista; b.textContent = v ? "Lección vista ✓" : "Marcar como vista"; b.setAttribute("aria-pressed", String(v)); };
  b.onclick = () => { progreso.marcarLeccion(id, !progreso.leccion(id)?.vista); pintar(); };
  pintar();
  return el;
}

let filtro = "";
async function practica(idModulo, idLeccion, idEjercicio) {
  const m = await cargarModulo(idModulo);
  const base = idLeccion ? `#/practica/${m.id}/${idLeccion}` : `#/practica/${m.id}`;
  const todos = m.ejercicios.filter((e) => !idLeccion || e.leccion === idLeccion);
  if (idEjercicio && filtro && todos.find((e) => e.id === idEjercicio)?.tipo !== filtro) filtro = "";
  if (!todos.some((e) => e.tipo === filtro)) filtro = "";
  const lista = todos.filter((e) => !filtro || e.tipo === filtro);
  const actual = lista.find((e) => e.id === idEjercicio) ?? lista.find((e) => !(progreso.ejercicio(e.id)?.mejor > 0)) ?? lista[0];
  if (!actual) throw new Error("No hay ejercicios aquí.");
  const l = m.lecciones.find((x) => x.id === idLeccion);
  const el = nodo(`<div class="practica">
    <nav class="migas"><a href="#/${l ? `leccion/${m.id}/${l.id}` : `modulo/${m.id}`}">${esc(l?.titulo ?? m.titulo)}</a></nav>
    <h1 tabindex="-1">Entender a detalle</h1>
    <label class="filtro">Tipo de ejercicio <select><option value="">Todos (${todos.length})</option>${Object.entries(TIPOS).map(([t, n]) => {
      const c = todos.filter((e) => e.tipo === t).length;
      return c ? `<option value="${t}" ${t === filtro ? "selected" : ""}>${n} (${c})</option>` : "";
    }).join("")}</select></label>
    <div class="aqui"></div><nav class="paso" aria-label="Ejercicios"></nav></div>`);
  el.querySelector("select").onchange = (ev) => { filtro = ev.target.value; if (location.hash === base) navegar(); else location.hash = base; };
  // Las direcciones con ejercicio usan "todos" cuando no hay lección.
  const url = (e) => `#/practica/${m.id}/${idLeccion ?? "todos"}/${e.id}`;
  const i = lista.indexOf(actual);
  el.querySelector(".paso").innerHTML = `${i > 0 ? `<a class="boton" href="${url(lista[i - 1])}">Anterior</a>` : "<span></span>"}<span>${i + 1} de ${lista.length}</span>${i < lista.length - 1 ? `<a class="boton" href="${url(lista[i + 1])}">Siguiente</a>` : `<a class="boton" href="#/modulo/${m.id}">Terminar</a>`}`;
  el.querySelector(".aqui").replaceWith(await dibujarEjercicio(actual, progreso));
  return el;
}

async function repaso(idModulo, id) {
  const modulos = await cargarRepasables(), m = modulos.find((x) => x.id === idModulo), e = m?.ejercicios.find((x) => x.id === id);
  if (!e) throw new Error("Ese ejercicio no existe.");
  const el = nodo(`<div class="practica"><nav class="migas"><a href="#/errores">Repaso</a>${m.id === "rapida" ? "" : `<a href="#/leccion/${m.id}/${e.leccion}">Volver a leer la lección</a>`}</nav>
    <h1 tabindex="-1">Repaso</h1><div class="aqui"></div><nav class="paso"><span></span><button type="button" class="siguiente">Siguiente</button></nav></div>`);
  el.querySelector(".aqui").replaceWith(e.tipo === "examen" ? dibujarPregunta(e, m, progreso) : await dibujarEjercicio(e, progreso));
  el.querySelector(".siguiente").onclick = () => {
    const c = colaRepaso(modulos, progreso), p = [...c.errores, ...c.hoy].find((x) => x.e.id !== id);
    location.hash = p ? urlRepaso(p.m, p.e) : "#/errores";
  };
  return el;
}

let avisoPendiente = "";
async function avance() {
  const el = vistaProgreso(await cargarDisponibles(), progreso, await cargarModulo("rapida"), await dominio(progreso));
  conectarRespaldo(el, progreso, (texto) => { avisoPendiente = texto; navegar(); });
  if (avisoPendiente) { el.querySelector(".aviso-respaldo").textContent = avisoPendiente; avisoPendiente = ""; }
  return el;
}

const RUTAS = {
  "": inicio, plan, modulo, leccion, repaso,
  practica: (m, l, e) => practica(m, l === "todos" ? undefined : l, e),
  errores: async () => vistaErrores(await cargarRepasables(), progreso),
  avance,
  examen: (...a) => examen(progreso, ...a),
  ...Object.fromEntries(Object.entries(RUTAS_RAPIDAS).map(([k, f]) => [k, (...a) => f(progreso, ...a)])),
};

let turno = 0, rutaPintada = null;
async function navegar() {
  const mio = ++turno, hash = location.hash || "#/";
  const [ruta = "", ...args] = hash.replace(/^#\/?/, "").split("/").map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  let vista;
  try {
    if (!Object.hasOwn(RUTAS, ruta)) throw new Error("Esa página no existe.");
    vista = await RUTAS[ruta](...args);
  } catch (e) {
    console.error(e);
    const local = location.protocol === "file:";
    vista = nodo(`<div><h1 tabindex="-1">No se pudo abrir</h1><p>${esc(local ? "" : e.message)}</p><p><a class="boton" href="#/">Volver al inicio</a></p></div>`);
  }
  if (mio !== turno) return; // el usuario ya se fue a otra pantalla
  contenedor.replaceChildren(vista);
  const mismaRuta = rutaPintada === hash, primera = rutaPintada === null;
  rutaPintada = hash;
  contenedor.dataset.ruta = hash; // señal de que la pantalla ya está lista
  document.title = `${vista.querySelector("h1")?.textContent ?? "Inicio"} | Ruta ACE`;
  document.querySelectorAll("[data-nav]").forEach((a) => {
    const activo = a.dataset.nav === (["errores", "repaso"].includes(ruta) ? "errores" : ["avance", "examen"].includes(ruta) ? ruta : ruta in RUTAS_RAPIDAS ? "rapida" : "inicio");
    if (activo) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  if (!mismaRuta) { scrollTo(0, 0); if (!primera) vista.querySelector("h1")?.focus({ preventScroll: true }); }
}

async function contarErrores() {
  const modulos = await cargarRepasables().catch(() => []);
  const { errores, hoy } = colaRepaso(modulos, progreso), n = errores.length + hoy.length;
  const racha = progreso.racha(), r = document.getElementById("racha");
  r.textContent = `Racha: ${racha} ${racha === 1 ? "día" : "días"}`;
  r.hidden = !racha;
  const c = document.getElementById("cuenta-errores");
  c.textContent = n || "";
  c.hidden = !n;
}

progreso.alCambiar(({ local }) => {
  contarErrores();
  document.getElementById("sin-guardar").hidden = !progreso.falloGuardado;
  // Si llegaron datos de otro dispositivo, refresca los resúmenes, pero nunca interrumpe un ejercicio.
  if (!local && /^#?\/?(avance|errores|plan|rapida|autoevaluacion|modulo\/.*)?$/.test(location.hash)) navegar();
});
addEventListener("hashchange", navegar);
// Tocar la pestaña donde ya estás no cambia la dirección: se regresa arriba para que se note.
document.querySelectorAll("[data-nav]").forEach((a) => a.addEventListener("click", () => {
  if (a.hash === (location.hash || "#/")) scrollTo({ top: 0, behavior: "smooth" });
}));
document.getElementById("sin-guardar").hidden = !almacen.temporal;
navegar();
contarErrores();
nube.iniciar();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
