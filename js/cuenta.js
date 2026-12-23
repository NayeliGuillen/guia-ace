// Menú de la cuenta en la barra superior: inicio de sesión y estado de la sincronización.
import { esc } from "./util.js";

// estado: [texto, color del punto]
const ESTADOS = {
  "sin-configurar": ["La sincronización aún no está configurada. Tu avance se guarda en este dispositivo.", ""],
  cargando: ["Conectando…", "espera"],
  "sin-sesion": ["Inicia sesión para continuar en otro dispositivo donde te quedaste aquí.", ""],
  sincronizando: ["Guardando en la nube…", "espera"],
  sincronizado: ["Progreso guardado en la nube", "bien"],
  "sin-conexion": ["Sin conexión. Tu avance se guarda aquí y se subirá cuando vuelva internet.", "espera"],
  error: ["No se pudo guardar en la nube", "mal"],
};
const icono = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const PERSONA = icono("M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5a7.5 7.5 0 0 1 15 0");
const SALIR = icono("M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M4 12h11M8 8l-4 4 4 4");
const avatar = (nombre) => `<span class="avatar" aria-hidden="true">${esc([...nombre][0]?.toUpperCase() ?? "")}</span>`;

/** Conecta el botón y el panel. Devuelve la función que los vuelve a dibujar cuando cambia el estado. */
export function montarCuenta(nube) {
  const boton = document.getElementById("cuenta-boton"), panel = document.getElementById("cuenta-panel"), caja = boton.parentElement;
  const abrir = (si) => { panel.hidden = !si; boton.setAttribute("aria-expanded", si); };
  boton.onclick = () => abrir(panel.hidden);
  panel.onclick = (ev) => { const a = ev.target.closest("[data-n]")?.dataset.n; if (a) nube[a](); };
  document.addEventListener("click", (ev) => { if (!ev.composedPath().includes(caja)) abrir(false); });
  document.addEventListener("keydown", (ev) => {
    if (ev.key !== "Escape" || panel.hidden) return;
    const dentro = caja.contains(document.activeElement);
    abrir(false);
    if (dentro) boton.focus();
  });
  addEventListener("hashchange", () => abrir(false));

  const dibujar = () => {
    const u = nube.usuario, nombre = u?.displayName || u?.email || "", [texto, color] = ESTADOS[nube.estado], conFoco = panel.contains(document.activeElement);
    const punto = color ? `<span class="punto ${color}" aria-hidden="true"></span>` : "";
    boton.className = u ? "con-sesion" : "";
    boton.innerHTML = u ? avatar(nombre) + punto : `${PERSONA}<span>Entrar</span>`;
    boton.setAttribute("aria-label", u ? `Cuenta de ${nombre}. ${texto}` : "Entrar. Guarda tu avance en la nube");
    panel.innerHTML = `${u ? `<div class="quien">${avatar(nombre)}<p><strong>${esc(nombre)}</strong>${u.email && u.email !== nombre ? `<span>${esc(u.email)}</span>` : ""}</p></div>` : ""}
      <p class="estado" role="status">${punto}<span>${esc(texto)}</span></p>${nube.error ? `<p class="mal">${esc(nube.error)}</p>` : ""}
      ${u && ["error", "sin-conexion"].includes(nube.estado) ? '<button type="button" data-n="sincronizar">Reintentar</button>' : ""}
      ${u ? `<button type="button" data-n="salir">${SALIR}Cerrar sesión</button>` : nube.estado === "sin-sesion" ? '<button type="button" class="principal" data-n="entrar">Iniciar sesión con Google</button>' : ""}`;
    if (conFoco) (panel.querySelector("button") ?? boton).focus();
  };
  dibujar();
  return dibujar;
}
