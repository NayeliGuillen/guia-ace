// Los tipos de ejercicio para entender a detalle. Cada uno devuelve su cuerpo y una función para evaluar la respuesta.
import { esc, fmt, nodo, mezclar } from "./util.js";
import { compararComando, compararOrden, compararHueco, dividir } from "./validador.js";
import { cargarFlags } from "./contenido.js";

export const TIPOS = {
  comando: "Escribir el comando", fichas: "Armar con fichas", huecos: "Completar espacios", ordenar: "Ordenar pasos",
  diagnostico: "Diagnosticar un error", opcion: "Opción múltiple", tarjeta: "Tarjeta", examen: "Pregunta tipo examen",
};

const listaProblemas = (items) => `<ul>${items.map((t) => `<li>${fmt(t)}</li>`).join("")}</ul>`;

function terminal(ej, flags, comprobar) {
  const el = nodo(`<div class="terminal">
    <div class="terminal-titulo">Terminal simulada</div>
    <div class="terminal-historia"></div>
    <label class="terminal-linea"><span class="prompt" aria-hidden="true">$</span>
      <textarea rows="3" aria-label="Escribe el comando" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" enterkeyhint="go"></textarea></label>
  </div>`);
  const area = el.querySelector("textarea"), historia = el.querySelector(".terminal-historia");
  const ajustar = () => { area.style.height = "auto"; area.style.height = `${area.scrollHeight}px`; };
  area.addEventListener("input", ajustar);
  area.addEventListener("keydown", (ev) => {
    // Enter ejecuta, salvo que la línea termine en "\" (igual que en una terminal real).
    if (ev.key !== "Enter" || ev.shiftKey || ev.isComposing) return;
    if (/\\\s*$/.test(area.value.slice(0, area.selectionStart))) return;
    ev.preventDefault();
    comprobar();
  });
  return {
    el, foco: area,
    evaluar() {
      const r = compararComando(area.value, ej.solucion, { alternativas: ej.alternativas, opcionales: ej.opcionales, descripciones: flags });
      const vacia = !area.value.trim();
      if (!vacia) {
        historia.innerHTML = `<pre><span class="prompt">$ </span>${esc(area.value.trim())}</pre><pre class="${r.ok ? "" : "error"}">${esc(r.ok ? ej.salida : "El comando no coincide con lo que pide el ejercicio. Revisa los detalles abajo.")}</pre>`;
      }
      const avisos = r.avisos.length ? `<p class="nota">Nota:</p>${listaProblemas(r.avisos)}` : "";
      return { ok: r.ok, vacia, respuesta: area.value.trim(), detalle: (r.ok ? "" : listaProblemas(r.problemas.map((p) => p.texto))) + avisos };
    },
    solucion: () => `<pre class="salida">${esc([ej.solucion, ...(ej.alternativas ?? [])].join("\n\n# También es válido:\n"))}</pre>`,
    bloquear(si) { area.readOnly = si; },
  };
}

function huecos(ej, _flags, comprobar) {
  const partes = ej.plantilla.split(/(\{\{\d+\}\})/);
  const el = nodo(`<div class="codigo huecos"><pre>${partes.map((p) => {
    const m = p.match(/^\{\{(\d+)\}\}$/);
    if (!m) return esc(p);
    const largo = Math.max(...ej.respuestas[m[1] - 1].map((r) => r.length));
    return `<input data-hueco="${m[1]}" aria-label="Espacio ${m[1]}" size="${Math.max(6, largo + 1)}" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off">`;
  }).join("")}</pre></div>`);
  const campos = [...el.querySelectorAll("input")];
  campos.forEach((c, i) => c.addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter") return;
    ev.preventDefault();
    if (campos[i + 1]) campos[i + 1].focus(); else comprobar();
  }));
  return {
    el, foco: campos[0],
    evaluar() {
      const malos = [];
      campos.forEach((c) => {
        const bien = compararHueco(c.value, ej.respuestas[c.dataset.hueco - 1]);
        c.classList.toggle("mal", !bien);
        c.setAttribute("aria-invalid", String(!bien));
        if (!bien) malos.push(c.value.trim() ? `Espacio ${c.dataset.hueco}: \`${c.value.trim()}\` no va ahí.` : `Espacio ${c.dataset.hueco}: falta completarlo.`);
      });
      return { ok: !malos.length, vacia: campos.every((c) => !c.value.trim()), respuesta: campos.map((c) => c.value.trim()).join(" | "), detalle: malos.length ? listaProblemas(malos) : "" };
    },
    solucion: () => `<pre class="salida">${esc(ej.plantilla.replace(/\{\{(\d+)\}\}/g, (_, n) => ej.respuestas[n - 1][0]))}</pre>`,
    bloquear(si) { campos.forEach((c) => { c.readOnly = si; }); },
  };
}

function ordenar(ej) {
  const nombre = new Map(ej.pasos.map((p) => [p.id, p.texto]));
  let orden = ej.pasos.map((p) => p.id);
  for (let i = 0; i < 20 && !compararOrden(orden, ej.dependencias).length; i++) orden = mezclar(orden);
  if (!compararOrden(orden, ej.dependencias).length) orden.reverse();
  const el = nodo('<ol class="ordenar"></ol>');
  let bloqueado = false;
  const dibujar = (foco) => {
    el.innerHTML = orden.map((id, i) => `<li data-id="${esc(id)}"><span>${fmt(nombre.get(id))}</span><span class="mover">
      <button type="button" data-mover="-1" aria-label="Subir paso ${i + 1}" ${i === 0 || bloqueado ? "disabled" : ""}>↑</button>
      <button type="button" data-mover="1" aria-label="Bajar paso ${i + 1}" ${i === orden.length - 1 || bloqueado ? "disabled" : ""}>↓</button></span></li>`).join("");
    if (foco) {
      const li = [...el.children].find((x) => x.dataset.id === foco.id);
      (li.querySelector(`[data-mover="${foco.d}"]:not(:disabled)`) ?? li.querySelector("button:not(:disabled)"))?.focus();
      li.classList.add("movido");
    }
  };
  el.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-mover]");
    if (!b) return;
    const id = b.closest("li").dataset.id, i = orden.indexOf(id), j = i + Number(b.dataset.mover);
    [orden[i], orden[j]] = [orden[j], orden[i]];
    dibujar({ id, d: b.dataset.mover });
  });
  dibujar();
  return {
    el,
    evaluar() {
      const mal = compararOrden(orden, ej.dependencias);
      return {
        ok: !mal.length, respuesta: orden.join(" > "),
        detalle: mal.length ? listaProblemas(mal.slice(0, 3).map(([a, b]) => `**${nombre.get(a)}** debe ir antes que **${nombre.get(b)}**.`)) + (mal.length > 3 ? `<p>Hay ${mal.length - 3} detalles más. Corrige estos primero.</p>` : "") : "",
      };
    },
    solucion: () => `<ol>${ej.pasos.map((p) => `<li>${fmt(p.texto)}</li>`).join("")}</ol>${ej.dependencias.length < ej.pasos.length * (ej.pasos.length - 1) / 2 ? '<p class="nota">Este es un orden válido. Puede haber otros, si cada recurso se crea antes de que otro lo use.</p>' : ""}`,
    bloquear(si) { bloqueado = si; dibujar(); },
  };
}

function fichas(ej, flags) {
  const todas = mezclar([...dividir(ej.solucion).piezas, ...ej.distractores]).map((texto, id) => ({ id, texto }));
  let elegidas = [], bloqueado = false;
  const el = nodo('<div class="fichas"><div class="codigo"><span class="prompt" aria-hidden="true">$ </span><span class="armado" role="group" aria-label="Tu comando"></span></div><p class="nota">Toca las fichas en orden. Toca una del comando para quitarla. Algunas sobran.</p><div class="banco" role="group" aria-label="Fichas disponibles"></div></div>');
  const boton = (f) => `<button type="button" class="ficha" data-ficha="${f.id}" ${bloqueado ? "disabled" : ""}>${esc(f.texto)}</button>`;
  const dibujar = (foco) => {
    el.querySelector(".armado").innerHTML = elegidas.map((i) => boton(todas[i])).join(" ");
    el.querySelector(".banco").innerHTML = todas.filter((f) => !elegidas.includes(f.id)).map(boton).join("");
    if (foco) (el.querySelector(".banco button") ?? el.querySelector(".armado button"))?.focus();
  };
  el.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-ficha]");
    if (!b) return;
    const i = Number(b.dataset.ficha);
    elegidas = elegidas.includes(i) ? elegidas.filter((x) => x !== i) : [...elegidas, i];
    dibujar(true);
  });
  dibujar();
  return {
    el,
    evaluar() {
      const texto = elegidas.map((i) => todas[i].texto).join(" ");
      const r = compararComando(texto, ej.solucion, { descripciones: flags });
      return { ok: r.ok, vacia: !texto, respuesta: texto, detalle: r.ok ? "" : listaProblemas(r.problemas.map((p) => p.texto)) };
    },
    solucion: () => `<pre class="salida">${esc(ej.solucion)}</pre>`,
    bloquear(si) { bloqueado = si; dibujar(); },
  };
}

let serie = 0;
function opciones(ej) {
  const correctas = [].concat(ej.correcta), varias = correctas.length > 1, grupo = `op${++serie}`;
  const el = nodo(`<fieldset class="opciones"><legend>${fmt(ej.pregunta ?? "Elige la mejor respuesta")}${varias ? ` (elige ${correctas.length})` : ""}</legend>
    ${mezclar(ej.opciones.map((o, i) => [o, i])).map(([o, i]) => `<label><input type="${varias ? "checkbox" : "radio"}" name="${grupo}" value="${i}"><span>${fmt(o.texto)}</span></label>`).join("")}</fieldset>`);
  const campos = [...el.querySelectorAll("input")];
  return {
    el,
    evaluar() {
      const elegidas = campos.filter((c) => c.checked).map((c) => Number(c.value));
      if (!elegidas.length) return { ok: false, vacia: true, respuesta: "", detalle: "<p>Elige una opción antes de comprobar.</p>" };
      const ok = elegidas.length === correctas.length && elegidas.every((i) => correctas.includes(i));
      const malas = elegidas.filter((i) => !correctas.includes(i));
      const items = malas.map((i) => ej.opciones[i].porque);
      if (!ok && elegidas.length < correctas.length) items.push(`Son ${correctas.length} respuestas correctas y elegiste ${elegidas.length}.`);
      if (!ok && elegidas.length > correctas.length) items.push(`Son solo ${correctas.length} respuestas correctas.`);
      return { ok, respuesta: elegidas.map((i) => ej.opciones[i].texto).join(" | "), detalle: ok ? "" : listaProblemas(items) };
    },
    solucion: () => `<ul>${ej.opciones.map((o, i) => `<li><strong>${correctas.includes(i) ? "Correcta" : "Incorrecta"}:</strong> ${fmt(o.texto)}<br>${fmt(o.porque)}</li>`).join("")}</ul>`,
    bloquear(si) { el.disabled = si; },
  };
}

const CUERPOS = { comando: terminal, fichas, huecos, ordenar, diagnostico: opciones, opcion: opciones };

/** Dibuja un ejercicio completo: enunciado, pistas, evaluación y solución. */
export async function dibujarEjercicio(ej, progreso) {
  const flags = ["comando", "fichas"].includes(ej.tipo) ? await cargarFlags().catch(() => ({})) : {};
  const el = nodo(`<article class="ejercicio" data-ejercicio="${esc(ej.id)}">
    <p class="tipo">${esc(TIPOS[ej.tipo])}</p>
    <h2 tabindex="-1">${fmt(ej.titulo)}</h2>
    <p>${fmt(ej.enunciado)}</p>
    ${ej.datos ? `<ul class="datos">${ej.datos.map((d) => `<li>${fmt(d)}</li>`).join("")}</ul>` : ""}
    ${ej.tipo === "diagnostico" ? `<pre class="salida" tabindex="0">${esc(ej.error)}</pre>` : ""}
    <div class="cuerpo"></div>
    ${ej.tipo === "comando" ? '<p class="nota">Enter ejecuta. Para seguir en otra línea, termina con <code>\\</code>.</p>' : ""}
    <div class="acciones">
      <button type="button" class="principal" data-a="comprobar">${ej.tipo === "comando" ? "Ejecutar" : "Comprobar"}</button>
      <button type="button" data-a="pista">Pista 1 de ${ej.pistas.length}</button>
      <button type="button" data-a="solucion">Ver solución</button>
      <button type="button" data-a="otra" hidden>Intentar de nuevo</button>
    </div>
    <ol class="pistas" aria-live="polite"></ol>
    <div class="resultado" role="status"></div>
  </article>`);
  const q = (s) => el.querySelector(s), boton = (a) => q(`[data-a="${a}"]`);
  let cuerpo, pistas, fallos, terminado;

  const comprobar = () => {
    if (terminado) return;
    const r = cuerpo.evaluar();
    if (r.vacia) { q(".resultado").innerHTML = `<div class="mal">${r.detalle || "<p>Escribe tu respuesta antes de comprobar.</p>"}</div>`; return; }
    if (!r.ok) {
      fallos++;
      progreso.registrarIntento(ej.id, { ok: false, respuesta: r.respuesta });
      q(".resultado").innerHTML = `<div class="mal"><h3>Todavía no</h3>${r.detalle}</div>`;
      return;
    }
    const puntos = Math.max(40, 100 - 15 * pistas - 10 * fallos);
    progreso.registrarIntento(ej.id, { ok: true, respuesta: r.respuesta, puntos });
    q(".resultado").innerHTML = `<div class="bien"><h3>Correcto: ${puntos} puntos</h3>${r.detalle}<p>${fmt(ej.explicacion)}</p></div>`;
    terminar();
  };
  const terminar = () => {
    terminado = true;
    cuerpo.bloquear(true);
    for (const a of ["comprobar", "pista", "solucion"]) boton(a).hidden = true;
    boton("otra").hidden = false;
  };
  const iniciar = () => {
    pistas = 0; fallos = 0; terminado = false;
    cuerpo = CUERPOS[ej.tipo](ej, flags, comprobar);
    q(".cuerpo").replaceChildren(cuerpo.el);
    q(".pistas").replaceChildren();
    q(".resultado").replaceChildren();
    for (const a of ["comprobar", "pista", "solucion"]) boton(a).hidden = false;
    boton("pista").disabled = false;
    boton("pista").textContent = `Pista 1 de ${ej.pistas.length}`;
    boton("otra").hidden = true;
  };
  boton("comprobar").addEventListener("click", comprobar);
  boton("otra").addEventListener("click", () => { iniciar(); (cuerpo.foco ?? q("h2")).focus(); });
  boton("pista").addEventListener("click", () => {
    q(".pistas").append(nodo(`<li>${fmt(ej.pistas[pistas])}</li>`));
    pistas++;
    const quedan = pistas < ej.pistas.length;
    boton("pista").disabled = !quedan;
    boton("pista").textContent = quedan ? `Pista ${pistas + 1} de ${ej.pistas.length}` : "Sin más pistas";
  });
  boton("solucion").addEventListener("click", () => {
    progreso.registrarIntento(ej.id, { ok: false, respuesta: "(vio la solución)" });
    q(".resultado").innerHTML = `<div class="solucion"><h3>Solución</h3>${cuerpo.solucion()}<p>${fmt(ej.explicacion)}</p><p class="nota">Quedó en “Repasar mis errores” para que lo intentes después.</p></div>`;
    terminar();
  });
  iniciar();
  return el;
}
