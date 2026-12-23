// Práctica rápida: fichas, tarjetas, árboles de decisión, autoevaluación, glosario y cursos.
import { cargarIndice, cargarModulo, cargarRapida } from "./contenido.js";
import { dibujarEjercicio } from "./ejercicios.js";
import { esc, fmt, nodo, barra } from "./util.js";

const migas = '<nav class="migas"><a href="#/rapida">Práctica rápida</a></nav>';
const paso = (ruta, lista, i) => `<nav class="paso" aria-label="Avanzar">${i > 0 ? `<a class="boton" href="#/${ruta}/${lista[i - 1].id}">Anterior</a>` : "<span></span>"}<span>${i + 1} de ${lista.length}</span>${i < lista.length - 1 ? `<a class="boton" href="#/${ruta}/${lista[i + 1].id}">Siguiente</a>` : '<a class="boton" href="#/rapida">Terminar</a>'}</nav>`;
/** El pedido en la dirección; si no hay, el primero sin dominar. */
function elegir(lista, id, progreso) {
  if (id && !lista.some((x) => x.id === id)) throw new Error("Esa práctica no existe.");
  const i = lista.findIndex((x) => (id ? x.id === id : !(progreso.ejercicio(x.id)?.mejor > 0) || progreso.ejercicio(x.id).pendiente));
  return Math.max(0, i);
}

/** Porcentaje de la autoevaluación, ponderado con el peso oficial de cada sección. */
export async function dominio(progreso) {
  const [{ secciones }, { puntos }] = await Promise.all([cargarIndice(), cargarRapida("autoevaluacion")]);
  return Math.round(secciones.reduce((s, x) => {
    const p = puntos.filter((y) => y.seccion === x.id);
    return s + (p.length ? (x.peso * p.filter((y) => progreso.leccion(y.id)?.vista).length) / p.length : 0);
  }, 0));
}

async function rapida(progreso) {
  const [m, { arboles }, d] = await Promise.all([cargarModulo("rapida"), cargarRapida("arboles"), dominio(progreso)]);
  const listos = (l) => { const e = m.ejercicios.filter((x) => x.leccion === l); return `${e.filter((x) => progreso.ejercicio(x.id)?.mejor > 0).length} de ${e.length}`; };
  const tarjeta = (r, t, p, n) => `<li><h2><a href="#/${r}">${t}</a></h2><p>${p}</p>${n ? `<p class="nota">${n}</p>` : ""}</li>`;
  return nodo(`<div><h1 tabindex="-1">Práctica rápida</h1><p>Actividades cortas sobre todo el examen, para cuando tienes unos minutos.</p>
    <ul class="modulos">
      ${tarjeta("fichas", "Armar comandos", "Construye el comando con fichas. Algunas sobran.", `${listos("fichas")} resueltos`)}
      ${tarjeta("tarjetas", "Tarjetas", "Preguntas breves con la trampa típica del examen.", `${listos("tarjetas")} dominadas`)}
      ${arboles.map((a) => tarjeta(`decidir/${a.id}`, esc(a.titulo), "Responde preguntas y llega al servicio adecuado.")).join("")}
      ${tarjeta("autoevaluacion", "Autoevaluación", "Marca lo que ya dominas de cada sección.", `${d} % según el peso del examen`)}
      ${tarjeta("glosario", "Glosario", "Los términos de balanceo en palabras sencillas.")}
      ${tarjeta("cursos", "Cursos oficiales", "Cursos y laboratorios de Google Skills relacionados.")}
    </ul></div>`);
}

async function fichas(progreso, id) {
  const { ejercicios } = await cargarRapida("fichas"), i = elegir(ejercicios, id, progreso);
  const el = nodo(`<div>${migas}<h1 tabindex="-1">Armar comandos</h1><div class="aqui"></div>${paso("fichas", ejercicios, i)}</div>`);
  el.querySelector(".aqui").replaceWith(await dibujarEjercicio(ejercicios[i], progreso));
  return el;
}

async function tarjetas(progreso, id) {
  const [{ tarjetas: lista }, { secciones }] = await Promise.all([cargarRapida("tarjetas"), cargarIndice()]);
  const i = elegir(lista, id, progreso), t = lista[i];
  const el = nodo(`<div>${migas}<h1 tabindex="-1">Tarjetas</h1>
    <article class="ejercicio tarjeta"><p class="tipo">Sección ${esc(secciones.find((s) => s.id === t.seccion).nombre)}</p><h2>${fmt(t.pregunta)}</h2>
      <p class="antes">Responde en tu mente antes de ver la respuesta.</p>
      <div class="acciones"><button type="button" class="principal" data-t="ver">Mostrar respuesta</button></div>
      <div class="respuesta" tabindex="-1" hidden><p>${fmt(t.respuesta)}</p><aside class="aviso alerta"><strong>Trampa del examen</strong><p>${fmt(t.trampa)}</p></aside>
        ${t.comando ? `<p class="nota">Comando relacionado: <code>${esc(t.comando)}</code></p>` : ""}
        <div class="acciones"><button type="button" class="principal" data-t="si">La sabía</button><button type="button" data-t="no">Repasar después</button></div>
        <p class="nota" role="status"></p></div></article>${paso("tarjetas", lista, i)}</div>`);
  el.querySelector(".tarjeta").addEventListener("click", (ev) => {
    const a = ev.target.closest("[data-t]")?.dataset.t;
    if (!a) return;
    const r = el.querySelector(".respuesta");
    if (a === "ver") { r.hidden = false; el.querySelector(".antes").hidden = true; ev.target.hidden = true; r.focus(); return; }
    progreso.registrarIntento(t.id, { ok: a === "si", respuesta: a === "si" ? "La sabía" : "Repasar", puntos: 100 });
    r.querySelectorAll("[data-t]").forEach((b) => { b.disabled = true; });
    r.querySelector("[role=status]").textContent = a === "si" ? "Marcada como dominada." : "La encontrarás en “Repasar mis errores”.";
  });
  return el;
}

async function decidir(_progreso, id = "balanceador") {
  const { arboles } = await cargarRapida("arboles"), arbol = arboles.find((a) => a.id === id);
  if (!arbol) throw new Error("Ese árbol no existe.");
  const el = nodo(`<div>${migas}<h1 tabindex="-1">${esc(arbol.titulo)}</h1><ol class="camino" aria-label="Tus respuestas"></ol><div class="decision"></div></div>`);
  let camino = []; // [{ paso, opcion }]
  const dibujar = (foco) => {
    const ultimo = camino.at(-1), opcion = ultimo && arbol.pasos[ultimo.paso].opciones[ultimo.opcion];
    const actual = opcion ? opcion.ir : arbol.inicio, r = opcion?.resultado, p = arbol.pasos[actual];
    el.querySelector(".camino").innerHTML = camino.map((c) => `<li>${fmt(arbol.pasos[c.paso].pregunta)} <strong>${fmt(arbol.pasos[c.paso].opciones[c.opcion].texto)}</strong></li>`).join("");
    el.querySelector(".decision").innerHTML = `${r
      ? `<article class="ejercicio"><p class="tipo">Recomendación</p><h2 tabindex="-1">${fmt(r.servicio)}</h2><p>${fmt(r.razon)}</p><h3>Costo</h3><p>${fmt(r.costo)}</p><h3>En el examen</h3><p>${fmt(r.cuidado)}</p></article>`
      : `<h2 tabindex="-1">${fmt(p.pregunta)}</h2><div class="elecciones">${p.opciones.map((o, i) => `<button type="button" data-o="${i}" data-p="${actual}">${fmt(o.texto)}</button>`).join("")}</div>`}
      ${camino.length ? '<div class="acciones"><button type="button" data-d="atras">Regresar una pregunta</button><button type="button" data-d="inicio">Empezar de nuevo</button></div>' : ""}`;
    if (foco) el.querySelector(".decision h2").focus();
  };
  el.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-o], [data-d]");
    if (!b) return;
    if (b.dataset.o) camino.push({ paso: b.dataset.p, opcion: Number(b.dataset.o) });
    else camino = b.dataset.d === "atras" ? camino.slice(0, -1) : [];
    dibujar(true);
  });
  dibujar();
  return el;
}

async function autoevaluacion(progreso) {
  const [{ secciones }, { puntos }] = await Promise.all([cargarIndice(), cargarRapida("autoevaluacion")]);
  const el = nodo(`<div>${migas}<h1 tabindex="-1">Autoevaluación</h1><p>Marca un punto solo si podrías explicárselo a otra persona.</p>
    <p class="total" role="status"></p><p class="nota">Es tu propia estimación, ponderada con el peso de cada sección. No predice el resultado del examen.</p>
    ${secciones.map((s) => `<fieldset class="opciones"><legend>${esc(s.nombre)} <span class="peso">${s.peso} % del examen</span></legend>${puntos.filter((p) => p.seccion === s.id).map((p) => `<label><input type="checkbox" value="${esc(p.id)}" ${progreso.leccion(p.id)?.vista ? "checked" : ""}><span>${fmt(p.texto)}</span></label>`).join("")}</fieldset>`).join("")}</div>`);
  const pintar = async () => { const d = await dominio(progreso); el.querySelector(".total").innerHTML = `<strong>${d} %</strong> ${barra(d, "Autoevaluación")}`; };
  el.addEventListener("change", (ev) => { progreso.marcarLeccion(ev.target.value, ev.target.checked); pintar(); });
  await pintar();
  return el;
}

async function glosario() {
  const { terminos } = await cargarRapida("glosario");
  const el = nodo(`<div>${migas}<h1 tabindex="-1">Glosario</h1><label class="filtro">Buscar <input type="search" autocomplete="off"></label>
    <dl class="partes">${terminos.map(([t, d]) => `<div><dt>${fmt(t)}</dt><dd>${fmt(d)}</dd></div>`).join("")}</dl><p role="status" class="nota"></p></div>`);
  const plano = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  el.querySelector("input").addEventListener("input", (ev) => {
    let n = 0;
    el.querySelectorAll("dl > div").forEach((x) => { x.hidden = !plano(x.textContent).includes(plano(ev.target.value.trim())); if (!x.hidden) n++; });
    el.querySelector("[role=status]").textContent = n ? "" : "No hay términos con ese texto.";
  });
  return el;
}

async function cursos() {
  const { cursos: lista } = await cargarRapida("cursos");
  return nodo(`<div>${migas}<h1 tabindex="-1">Cursos oficiales</h1><p>Están en Google Skills. Algunos laboratorios requieren créditos o una suscripción.</p>
    <ul class="errores">${lista.map((c) => `<li><a href="https://www.skills.google/course_templates/${Number(c.plantilla)}?hl=es-419" target="_blank" rel="noopener">${esc(c.titulo)}</a><p class="nota">${esc(c.tema)}</p></li>`).join("")}</ul></div>`);
}

export const RUTAS_RAPIDAS = { rapida, fichas, tarjetas, decidir, autoevaluacion, glosario, cursos };
