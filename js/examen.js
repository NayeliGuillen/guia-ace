// Modo examen: práctica con explicaciones, minisimulacro por módulo y simulacro completo, los dos con reloj.
import { cargarDisponibles, cargarIndice, cargarModulo } from "./contenido.js";
import { claveDia, preparacion, maestria } from "./progreso.js";
import { esc, fmt, nodo, anillo, barra, fecha, mezclar } from "./util.js";

export const TANDA = 10;
export const SIMULACRO = { preguntas: 15, minutos: 30 };
export const COMPLETO = { id: "completo", preguntas: 50, minutos: 120 };
const correctas = (q) => [].concat(q.correcta);
export const acierta = (q, elegidas) => elegidas.length === correctas(q).length && elegidas.every((i) => correctas(q).includes(i));
const texto = (q, elegidas) => elegidas.map((i) => q.opciones[i].texto).join(" | ") || "(sin responder)";
const migas = (m) => `<nav class="migas"><a href="#/examen/${m.id}">Modo examen</a></nav>`;

/** Opciones de una pregunta. En las de una sola respuesta, elegir otra reemplaza la anterior. */
let serie = 0;
function formulario(q, orden, elegidas = [], alCambiar = () => {}) {
  const n = correctas(q).length, grupo = `ex${++serie}`;
  const el = nodo(`<fieldset class="opciones letras"><legend>${fmt(q.pregunta)}${n > 1 ? ` <span class="chip">Elige ${n}</span>` : ""}</legend>
    ${orden.map((i) => `<label><input type="${n > 1 ? "checkbox" : "radio"}" name="${grupo}" value="${i}" ${elegidas.includes(i) ? "checked" : ""}><span>${fmt(q.opciones[i].texto)}</span></label>`).join("")}</fieldset>`);
  const leer = () => [...el.querySelectorAll("input:checked")].map((c) => Number(c.value));
  el.addEventListener("change", () => alCambiar(leer()));
  return { el, leer };
}

/** Por qué sí y por qué no, opción por opción. */
function explicacion(q, elegidas, m) {
  const ok = correctas(q), fila = (i) => {
    const bien = ok.includes(i), mia = elegidas.includes(i);
    return `<li class="${bien ? "si" : "no"}"><strong>${bien ? "Correcta" : "Incorrecta"}${mia ? ", la elegiste" : ""}:</strong> ${fmt(q.opciones[i].texto)}<br><span>${fmt(q.opciones[i].porque)}</span></li>`;
  };
  const resto = q.opciones.map((_, i) => i).filter((i) => !ok.includes(i));
  return `<ul class="razones">${[...ok, ...resto.filter((i) => elegidas.includes(i)), ...resto.filter((i) => !elegidas.includes(i))].map(fila).join("")}</ul>
    <p>${fmt(q.explicacion)}</p><p class="clave"><strong>Cómo reconocerla:</strong> ${fmt(q.clave)}</p>
    <p class="nota"><a href="#/leccion/${esc(m.id)}/${esc(q.leccion)}">Entenderlo a detalle: ${esc(m.lecciones.find((l) => l.id === q.leccion).titulo)}</a>${q.fuente ? `<br>Fuente: <a href="${esc(q.fuente[1])}" target="_blank" rel="noopener">${esc(q.fuente[0])}</a>` : ""}</p>`;
}

const encabezado = (q) => `<h2 tabindex="-1">${fmt(q.titulo)}</h2><p>${fmt(q.enunciado)}</p>`;

/** Reparte el total según el peso de cada sección y, dentro de ella, toma por turnos de cada módulo para que ninguno domine. */
export function elegirPreguntas(modulos, secciones, total = COMPLETO.preguntas) {
  return mezclar(secciones.flatMap((s) => {
    const pilas = mezclar(modulos.filter((m) => m.seccion === s.id)).map((m) => mezclar(m.examen)), lista = [], n = Math.round((total * s.peso) / 100);
    while (lista.length < n && pilas.some((p) => p.length)) for (const p of pilas) if (p.length && lista.length < n) lista.push(p.pop());
    return lista;
  }));
}
/** Aciertos por grupo, en el orden en que aparecen los grupos. */
export function porGrupo(resultados, grupos, grupoDe) {
  return grupos.map((g) => { const r = resultados.filter((x) => grupoDe(x.q) === g.id); return { ...g, total: r.length, aciertos: r.filter((x) => x.ok).length }; }).filter((g) => g.total);
}
export const hizoCompletoHoy = (progreso) => progreso.simulacros(COMPLETO.id).some((s) => claveDia(s.fecha) === claveDia(progreso.ahora()));

/** Una pregunta que se corrige al momento. La usan la práctica y "Repaso". */
export function dibujarPregunta(q, m, progreso, alResponder = () => {}) {
  const el = nodo(`<article class="ejercicio" data-ejercicio="${esc(q.id)}"><p class="tipo">Pregunta tipo examen</p>${encabezado(q)}<div class="cuerpo"></div>
    <div class="acciones"><button type="button" class="principal">Responder</button></div><div class="resultado" role="status"></div></article>`);
  const f = formulario(q, mezclar(q.opciones.map((_, i) => i))), boton = el.querySelector("button"), res = el.querySelector(".resultado"), n = correctas(q).length;
  el.querySelector(".cuerpo").append(f.el);
  boton.onclick = () => {
    const e = f.leer();
    if (e.length !== n) { res.innerHTML = `<div class="mal"><p>${n > 1 ? `Elige ${n} opciones. Llevas ${e.length}.` : "Elige una opción antes de responder."}</p></div>`; return; }
    const ok = acierta(q, e);
    progreso.registrarIntento(q.id, { ok, respuesta: texto(q, e), puntos: 100 });
    f.el.disabled = true;
    boton.parentElement.remove();
    f.el.querySelectorAll("input").forEach((c) => c.closest("label").classList.add(correctas(q).includes(Number(c.value)) ? "acierto" : c.checked ? "fallo" : "neutra"));
    res.innerHTML = `<div class="${ok ? "bien" : "mal"}"><h3>${ok ? "Correcto" : "No era esa. Mira por qué"}</h3>${explicacion(q, e, m)}</div>`;
    alResponder(ok);
  };
  return el;
}

const historial = (hechos, titulo) => (hechos.length ? `<section><h2>${titulo}</h2><ul class="errores">${hechos.map((s) => `<li><strong>${Math.round((100 * s.aciertos) / s.total)} %</strong> (${s.aciertos} de ${s.total}) <span class="nota">${fecha(s.fecha)}</span></li>`).join("")}</ul></section>` : "");

async function portada(progreso, m) {
  const p = preparacion(progreso, m.examen), vistas = m.examen.filter((q) => progreso.ejercicio(q.id)).length;
  const enCurso = leerSesion(progreso, m), hechos = progreso.simulacros(m.id);
  return nodo(`<div>
    <header class="portada"><div><h1 tabindex="-1">Modo examen</h1><p>Casos cortos como los del examen real: lees una situación y eliges la mejor solución.</p><p><a class="boton" href="#/modulo/${m.id}">Lecciones de ${esc(m.titulo)}</a></p></div>
      ${anillo(p, "Listo para el examen", "examen")}</header>
    <ul class="modulos dos">
      <li class="modo-examen"><h2><a href="#/examen/${m.id}/practica">Practicar con explicaciones</a></h2><p>Hasta ${TANDA} preguntas. Después de cada una ves por qué cada opción es correcta o no.</p><p class="nota">Has visto ${vistas} de ${m.examen.length} preguntas.</p></li>
      <li class="modo-examen"><h2><a href="#/examen/${m.id}/simulacro">${enCurso ? "Continuar minisimulacro" : "Minisimulacro"}</a></h2><p>${SIMULACRO.preguntas} preguntas en ${SIMULACRO.minutos} minutos, al ritmo del examen. Las explicaciones salen al final.</p></li></ul>
    ${historial(hechos, "Tus minisimulacros")}
    <section><h2>Cómo se calcula tu preparación</h2><p>Una pregunta vale 50 % al acertarla. Sube a 75 % y a 100 % si la aciertas otra vez en días distintos, y vuelve a 0 % si la fallas. Así mide lo que recuerdas, no lo que acabas de leer.</p>
      <p class="nota">Son preguntas propias, no del examen real. Google no publica el puntaje para aprobar, así que este porcentaje no predice tu resultado.</p></section></div>`);
}

function practica(progreso, m, idLeccion) {
  const l = m.lecciones.find((x) => x.id === idLeccion);
  if (idLeccion && !l) throw new Error("Esa lección no existe.");
  const lista = mezclar(m.examen.filter((q) => !l || q.leccion === l.id)).sort((a, b) => maestria(progreso.ejercicio(a.id)) - maestria(progreso.ejercicio(b.id))).slice(0, TANDA);
  if (!lista.length) throw new Error("Esta lección todavía no tiene preguntas tipo examen.");
  const el = nodo(`<div class="practica">${l ? `<nav class="migas"><a href="#/leccion/${m.id}/${l.id}">${esc(l.titulo)}</a></nav>` : migas(m)}
    <h1 tabindex="-1">Practicar para el examen</h1><p class="nota cuenta"></p><div class="aqui"></div><nav class="paso" aria-label="Preguntas"></nav></div>`);
  const fallos = [];
  let i = 0;
  const pintar = (foco) => {
    const q = lista[i], ultima = i === lista.length - 1, paso = el.querySelector(".paso");
    el.querySelector(".cuenta").textContent = `Pregunta ${i + 1} de ${lista.length}`;
    paso.replaceChildren();
    el.querySelector(".aqui").replaceChildren(dibujarPregunta(q, m, progreso, (ok) => {
      if (!ok) fallos.push(q);
      const b = nodo(`<button type="button" class="principal">${ultima ? "Ver resultado" : "Siguiente pregunta"}</button>`);
      b.onclick = () => { i++; if (ultima) resumen(); else pintar(true); };
      paso.replaceChildren(nodo("<span></span>"), b);
    }));
    if (foco) { scrollTo(0, 0); el.querySelector("h2").focus({ preventScroll: true }); }
  };
  const resumen = () => {
    el.querySelector(".cuenta").textContent = "";
    el.querySelector(".paso").replaceChildren();
    el.querySelector(".aqui").replaceChildren(nodo(`<article class="ejercicio"><h2 tabindex="-1">Acertaste ${lista.length - fallos.length} de ${lista.length}</h2>
      ${fallos.length ? `<p>Repasa estos temas. Las preguntas quedaron en Repaso.</p><ul>${[...new Set(fallos.map((q) => q.leccion))].map((id) => `<li><a href="#/leccion/${m.id}/${id}">${esc(m.lecciones.find((x) => x.id === id).titulo)}</a></li>`).join("")}</ul>` : "<p>Volverán en unos días para comprobar que las recuerdas.</p>"}
      <div class="acciones"><a class="boton principal" href="#/examen/${m.id}">Volver al modo examen</a>${fallos.length ? '<a class="boton" href="#/errores">Ir a Repaso</a>' : ""}</div></article>`));
    scrollTo(0, 0); el.querySelector("h2").focus({ preventScroll: true });
  };
  pintar();
  return el;
}

/* Simulacros: la sesión se guarda en este dispositivo para no perderla al recargar. */
const clave = (progreso, m) => `ace.simulacro.v1.${m.id}${progreso.cuenta ? `.${progreso.cuenta}` : ""}`;
function guardarSesion(progreso, m, s) {
  try { if (s) progreso.almacen.setItem(clave(progreso, m), JSON.stringify(s)); else progreso.almacen.removeItem(clave(progreso, m)); } catch { /* sigue en memoria */ }
}
function leerSesion(progreso, m) {
  try {
    const s = JSON.parse(progreso.almacen.getItem(clave(progreso, m)));
    const valida = s && Number.isFinite(s.fin) && s.items.length && s.items.every((x) => {
      const q = m.examen.find((y) => y.id === x.id);
      return q && x.orden.length === q.opciones.length && new Set(x.orden).size === x.orden.length && [...x.orden, ...x.elegidas].every((i) => q.opciones[i]);
    });
    return valida ? s : null;
  } catch { return null; }
}

/** m: un módulo, o el simulacro completo, que trae las preguntas de todos (ver `completo`). */
function simulacro(progreso, m) {
  const entero = m.id === COMPLETO.id, reglas = entero ? COMPLETO : SIMULACRO, volver = entero ? "#/examen" : `#/examen/${m.id}`, duenio = (q) => (entero ? m.modulos.find((x) => x.id === q.modulo) : m);
  const el = nodo(`<div class="practica">${entero ? '<nav class="migas"><a href="#/examen">Modo examen</a></nav>' : migas(m)}<h1 tabindex="-1">${entero ? "Simulacro completo" : "Minisimulacro"}</h1><div class="aqui"></div></div>`), caja = el.querySelector(".aqui");
  const pregunta = (x) => m.examen.find((q) => q.id === x.id);
  const total = Math.min(reglas.preguntas, m.examen.length);
  let s = leerSesion(progreso, m), i = 0, reloj = null;
  const enfocar = () => { scrollTo(0, 0); caja.querySelector("h2")?.focus({ preventScroll: true }); };

  const intro = () => {
    caja.replaceChildren(nodo(`<div><article class="ejercicio"><h2 tabindex="-1">Antes de empezar</h2><ul>
      <li>Son ${total} preguntas y tienes ${entero ? "2 horas" : `${reglas.minutos} minutos`}.</li>${entero ? "<li>El reparto por sección sigue la guía oficial: 20, 30, 30 y 20 %.</li>" : ""}<li>Puedes cambiar respuestas, saltar preguntas y marcarlas para revisar.</li>
      <li>No hay pistas. Verás las explicaciones al terminar.</li><li>El reloj sigue corriendo aunque cierres la página.</li></ul>
      <div class="acciones"><button type="button" class="principal">Empezar</button></div></article>${entero ? historial(progreso.simulacros(m.id), "Tus simulacros completos") : ""}</div>`));
    caja.querySelector("button").onclick = () => {
      s = { fin: Date.now() + reglas.minutos * 60000, items: (entero ? elegirPreguntas(m.modulos, m.secciones) : mezclar(m.examen).slice(0, total)).map((q) => ({ id: q.id, orden: mezclar(q.opciones.map((_, k) => k)), elegidas: [], marcada: false })) };
      i = 0; guardarSesion(progreso, m, s); correr(); pintar(); enfocar();
    };
  };
  const tic = () => {
    const r = Math.max(0, s.fin - Date.now()), horas = Math.floor(r / 3600000), min = Math.floor((r % 3600000) / 60000), dos = (n) => String(n).padStart(2, "0"), seg = dos(Math.floor((r % 60000) / 1000));
    const t = caja.querySelector(".reloj");
    if (t) { t.textContent = horas ? `${horas}:${dos(min)}:${seg}` : `${min}:${seg}`; t.classList.toggle("poco", r < 300000); }
    if (r <= 0) terminar(true);
  };
  const correr = () => {
    clearInterval(reloj);
    reloj = setInterval(() => { if (el.isConnected) tic(); else clearInterval(reloj); }, 1000);
  };
  const pintar = () => {
    const x = s.items[i], q = pregunta(x);
    const estado = () => s.items.map((y, k) => `<button type="button" data-ir="${k}" class="${y.elegidas.length ? "hecha" : ""} ${y.marcada ? "marcada" : ""}" ${k === i ? 'aria-current="true"' : ""} aria-label="Pregunta ${k + 1}, ${y.elegidas.length ? "respondida" : "sin responder"}${y.marcada ? ", marcada" : ""}">${k + 1}</button>`).join("");
    caja.replaceChildren(nodo(`<div><div class="tablero"><span>Pregunta ${i + 1} de ${s.items.length}</span><span class="reloj" role="timer" aria-label="Tiempo restante"></span></div>
      <article class="ejercicio" data-ejercicio="${esc(q.id)}">${encabezado(q)}<div class="cuerpo"></div>
        <div class="acciones"><button type="button" data-s="marcar" aria-pressed="${x.marcada}">${x.marcada ? "Quitar marca" : "Marcar para revisar"}</button></div></article>
      <nav class="paso" aria-label="Preguntas"><button type="button" data-ir="${i - 1}" ${i ? "" : "disabled"}>Anterior</button><button type="button" data-ir="${i + 1}" ${i < s.items.length - 1 ? "" : "disabled"}>Siguiente</button></nav>
      <div class="mapa" role="group" aria-label="Ir a una pregunta">${estado()}</div>
      <div class="acciones cierre"><button type="button" class="principal" data-s="terminar">Terminar y ver resultado</button><span class="nota" role="status"></span></div></div>`));
    caja.querySelector(".cuerpo").append(formulario(q, x.orden, x.elegidas, (e) => { x.elegidas = e; guardarSesion(progreso, m, s); caja.querySelector(".mapa").innerHTML = estado(); }).el);
    tic();
  };
  let confirmar = false;
  caja.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-ir], [data-s]");
    if (!b || !s) return;
    if (b.dataset.ir) { i = Number(b.dataset.ir); confirmar = false; pintar(); enfocar(); return; }
    if (b.dataset.s === "marcar") { s.items[i].marcada = !s.items[i].marcada; guardarSesion(progreso, m, s); pintar(); caja.querySelector('[data-s="marcar"]')?.focus(); return; }
    const faltan = s.items.filter((x) => x.elegidas.length !== correctas(pregunta(x)).length).length;
    if (faltan && !confirmar) { confirmar = true; b.textContent = "Terminar de todos modos"; b.nextElementSibling.textContent = faltan === 1 ? "Falta completar 1 pregunta. Contará como fallada." : `Falta completar ${faltan} preguntas. Contarán como falladas.`; return; }
    terminar(false);
  });
  const desglose = (r) => {
    const temas = porGrupo(r, m.modulos, (q) => q.modulo).filter((g) => g.aciertos < g.total).sort((a, b) => a.aciertos / a.total - b.aciertos / b.total);
    return `<section><h2>Resultado por sección</h2><ul class="errores">${porGrupo(r, m.secciones, (q) => duenio(q).seccion).map((g) => `<li><strong>${esc(g.nombre)}</strong><p class="doble examen"><span>${g.aciertos} de ${g.total}</span>${barra(Math.round((100 * g.aciertos) / g.total), g.nombre)}<span>${Math.round((100 * g.aciertos) / g.total)} %</span></p></li>`).join("")}</ul></section>
      ${temas.length ? `<section><h2>Qué estudiar primero</h2><p>Los módulos donde más fallaste, de menor a mayor resultado.</p><ol>${temas.slice(0, 5).map((g) => `<li><a href="#/modulo/${g.id}">${esc(g.titulo)}</a> (${g.aciertos} de ${g.total})</li>`).join("")}</ol></section>` : ""}`;
  };
  const terminar = (tiempo) => {
    clearInterval(reloj);
    const r = s.items.map((x) => ({ x, q: pregunta(x) })).map(({ x, q }) => ({ x, q, ok: acierta(q, x.elegidas) }));
    s = null;
    guardarSesion(progreso, m, null);
    // Las que quedaron en blanco cuentan en el resultado, pero no como error de conocimiento.
    for (const { x, q, ok } of r) if (x.elegidas.length) progreso.registrarIntento(q.id, { ok, respuesta: texto(q, x.elegidas), puntos: 100 });
    const aciertos = r.filter((y) => y.ok).length;
    progreso.registrarSimulacro({ modulo: m.id, aciertos, total: r.length });
    caja.replaceChildren(nodo(`<div><article class="ejercicio">${tiempo ? "<p>Se acabó el tiempo.</p>" : ""}<h2 tabindex="-1">Acertaste ${aciertos} de ${r.length}</h2>${anillo(Math.round((100 * aciertos) / r.length), "Resultado", "examen")}
      <p>Abre cada pregunta para ver la explicación. Las que respondiste mal ya están en Repaso.</p>
      <div class="acciones"><a class="boton principal" href="${volver}">Volver al modo examen</a><a class="boton" href="#/errores">Ir a Repaso</a></div></article>
      ${entero ? desglose(r) : ""}
      <section class="revision">${r.map(({ x, q, ok }, k) => `<details><summary><span class="marca-${ok ? "si" : "no"}">${ok ? "Bien" : x.elegidas.length ? "Mal" : "En blanco"}</span> ${k + 1}. ${fmt(q.titulo)}</summary><p>${fmt(q.enunciado)}</p><p><strong>${fmt(q.pregunta)}</strong></p>${explicacion(q, x.elegidas, duenio(q))}</details>`).join("")}</section></div>`));
    enfocar();
  };
  if (!s) intro();
  else if (s.fin <= Date.now()) queueMicrotask(() => terminar(true));
  else { i = Math.max(0, s.items.findIndex((x) => !x.elegidas.length)); correr(); pintar(); }
  return el;
}

/** Junta las preguntas de todos los módulos para el simulacro completo. */
async function completo() {
  const [indice, modulos] = await Promise.all([cargarIndice(), cargarDisponibles()]);
  const con = modulos.map((m) => ({ ...m, examen: m.examen.map((q) => ({ ...q, modulo: m.id })) }));
  return { id: COMPLETO.id, secciones: indice.secciones, modulos: con, examen: con.flatMap((m) => m.examen) };
}

/** #/examen, #/examen/completo, #/examen/modulo, #/examen/modulo/practica[/leccion] y #/examen/modulo/simulacro */
export async function examen(progreso, idModulo, vista, idLeccion) {
  if (idModulo === COMPLETO.id) {
    if (vista) throw new Error("Esa página no existe.");
    return simulacro(progreso, await completo());
  }
  const conExamen = idModulo ? [await cargarModulo(idModulo)] : (await cargarDisponibles()).filter((m) => m.examen.length);
  if (!idModulo && conExamen.length > 1) {
    return nodo(`<div><h1 tabindex="-1">Modo examen</h1><ul class="modulos dos"><li class="modo-examen"><h2><a href="#/examen/${COMPLETO.id}">${leerSesion(progreso, { id: COMPLETO.id, examen: conExamen.flatMap((m) => m.examen) }) ? "Continuar simulacro completo" : "Simulacro completo"}</a></h2><p>${COMPLETO.preguntas} preguntas en 2 horas, con temas de las cuatro secciones, como el examen real.</p></li></ul>
      ${historial(progreso.simulacros(COMPLETO.id), "Tus simulacros completos")}<h2>Por módulo</h2><ul class="modulos">${conExamen.map((m) => `<li class="modo-examen"><h3><a href="#/examen/${m.id}">${esc(m.titulo)}</a></h3><p class="nota">${m.examen.length} preguntas. Preparación: ${preparacion(progreso, m.examen)} %</p></li>`).join("")}</ul></div>`);
  }
  const m = conExamen[0];
  if (!m?.examen.length) throw new Error("Este módulo todavía no tiene preguntas tipo examen.");
  if (vista === "practica") return practica(progreso, m, idLeccion);
  if (vista === "simulacro") return simulacro(progreso, m);
  if (vista) throw new Error("Esa página no existe.");
  return portada(progreso, m);
}
