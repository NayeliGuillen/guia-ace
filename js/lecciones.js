// Convierte los bloques de una lección (JSON) en HTML.
import { esc, fmt, nodo, copiar } from "./util.js";

/** Une las partes: el comando base en la primera línea y cada flag en la suya. */
export function armarComando(partes) {
  return partes.map(([t]) => t).reduce((s, t) => (s === "" ? t : s + (t.startsWith("-") ? " \\\n  " : " ") + t), "");
}

const BLOQUES = {
  texto: (b) => b.parrafos.map((p) => `<p>${fmt(p)}</p>`).join(""),
  lista: (b) => {
    const e = b.ordenada ? "ol" : "ul";
    return `<${e}>${b.items.map((i) => `<li>${fmt(i)}</li>`).join("")}</${e}>`;
  },
  analogia: (b) => `<aside class="analogia"><strong>Piénsalo así</strong><p>${fmt(b.texto)}</p></aside>`,
  aviso: (b) => `<aside class="aviso ${esc(b.nivel)}"><strong>${esc({ antiguo: "Método antiguo", alerta: "Cuidado", info: "Dato útil" }[b.nivel])}</strong><p>${fmt(b.texto)}</p></aside>`,
  tabla: (b) => `<div class="tabla" tabindex="0" role="region" aria-label="${esc(b.titulo ?? "Tabla")}"><table><thead><tr>${b.encabezados.map((h) => `<th scope="col">${fmt(h)}</th>`).join("")}</tr></thead><tbody>${b.filas.map((f) => `<tr>${f.map((c, i) => (i ? `<td>${fmt(c)}</td>` : `<th scope="row">${fmt(c)}</th>`)).join("")}</tr>`).join("")}</tbody></table></div>`,
  ruta: (b) => `<ol class="ruta">${b.pasos.map(([n, d]) => `<li><strong>${fmt(n)}</strong><span>${fmt(d)}</span></li>`).join("")}</ol>`,
  salida: (b) => `<pre class="salida" tabindex="0">${esc(b.texto)}</pre>`,
  comando: comando,
};

function comando(b) {
  let codigo = "";
  b.partes.forEach(([t], i) => {
    if (i) codigo += t.startsWith("-") ? ` <i>\\</i>\n  ` : " ";
    codigo += `<button type="button" class="parte" data-parte="${i}">${esc(t)}</button>`;
  });
  return `<article class="comando" data-comando="${esc(b.id)}">
    <h3>${fmt(b.nombre)}</h3>
    <p>${fmt(b.para)}</p>
    <div class="codigo"><button type="button" class="copiar">Copiar</button><pre tabindex="0"><span class="prompt" aria-hidden="true">$ </span>${codigo}</pre></div>
    <p class="nota">Toca una parte del comando para ubicar su explicación.</p>
    <dl class="partes">${b.partes.map(([t, e], i) => `<div data-explica="${i}"><dt><code>${esc(t)}</code></dt><dd>${fmt(e)}</dd></div>`).join("")}</dl>
    <h4>En qué orden va y por qué</h4><p>${fmt(b.orden)}</p>
    <h4>Qué salida esperar</h4><pre class="salida" tabindex="0">${esc(b.salida)}</pre>
    <h4>Errores comunes</h4><ul>${b.errores.map(([e, s]) => `<li><strong>${fmt(e)}</strong> ${fmt(s)}</li>`).join("")}</ul>
    <h4>Cómo comprobar que funcionó</h4><p>${fmt(b.comprobar)}</p>
  </article>`;
}

export function dibujarBloques(bloques) {
  const caja = nodo('<div class="bloques"></div>');
  for (const b of bloques) {
    const dibujar = BLOQUES[b.tipo];
    if (!dibujar) { console.warn("Bloque desconocido:", b.tipo); continue; }
    const etiqueta = b.enfoque ? `<p class="chip ${b.enfoque}">${b.enfoque === "examen" ? "Clave para el examen" : "Para entender mejor"}</p>` : "";
    const titulo = etiqueta + (b.titulo ? `<h2>${fmt(b.titulo)}</h2>` : "");
    const s = nodo(`<section class="bloque">${titulo}${dibujar(b)}</section>`);
    if (b.tipo === "comando") {
      s.addEventListener("click", (ev) => {
        const parte = ev.target.closest(".parte");
        if (parte) {
          s.querySelectorAll(".activa").forEach((x) => x.classList.remove("activa"));
          const exp = s.querySelector(`[data-explica="${parte.dataset.parte}"]`);
          parte.classList.add("activa");
          exp.classList.add("activa");
          exp.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
        }
        const boton = ev.target.closest(".copiar");
        if (boton) copiar(armarComando(b.partes), boton);
      });
    }
    caja.append(s);
  }
  return caja;
}
