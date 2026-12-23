// Ayudas para crear HTML de forma segura.
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

/** Texto de los JSON: admite `código`, **negrita** y [enlace](https://...). Nunca HTML. */
export function fmt(s) {
  return esc(s).split(/(`[^`]+`)/).map((parte) => (/^`[^`]+`$/.test(parte)
    ? `<code>${parte.slice(1, -1)}</code>`
    : parte.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>'))).join("");
}

/** Crea un elemento a partir de una plantilla HTML. */
export function nodo(html) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export const fecha = (ms) => (ms ? new Date(ms).toLocaleDateString("es", { day: "numeric", month: "short", year: "numeric" }) : "Sin repasar");

export function barra(valor, etiqueta) {
  return `<span class="barra" role="progressbar" aria-label="${esc(etiqueta)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${valor}"><span style="width:${valor}%"></span></span>`;
}

/** Medidor circular con el porcentaje en el centro. */
export function anillo(valor, etiqueta, clase = "") {
  return `<div class="anillo ${clase}" role="img" aria-label="${esc(etiqueta)}: ${valor} %"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="50"/><circle class="lleno" cx="60" cy="60" r="50" pathLength="100" stroke-dasharray="${valor} 100" ${valor ? "" : 'visibility="hidden"'}/><text x="60" y="69">${valor}%</text></svg><span>${esc(etiqueta)}</span></div>`;
}

export function mezclar(lista) {
  const r = [...lista];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}

export async function copiar(texto, boton) {
  const antes = boton.textContent;
  try { await navigator.clipboard.writeText(texto); boton.textContent = "Copiado"; }
  catch { boton.textContent = "No se pudo copiar"; }
  setTimeout(() => { boton.textContent = antes; }, 1600);
}
