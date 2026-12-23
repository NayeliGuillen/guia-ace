// Botón de modo claro y oscuro. La elección se guarda solo en este dispositivo; si no hay, manda el sistema.
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const SOL = svg("M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4");
const LUNA = svg("M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z");

export function montarTema(almacen) {
  const boton = document.getElementById("tema"), raiz = document.documentElement;
  const dibujar = () => {
    const oscuro = raiz.dataset.tema === "oscuro", texto = `Cambiar a modo ${oscuro ? "claro" : "oscuro"}`;
    boton.innerHTML = oscuro ? SOL : LUNA;
    boton.setAttribute("aria-label", texto);
    boton.title = texto;
  };
  const actualizar = () => { window.aplicarTema(); dibujar(); };
  boton.onclick = () => {
    raiz.dataset.tema = raiz.dataset.tema === "oscuro" ? "claro" : "oscuro";
    try { almacen.setItem("ace.tema", raiz.dataset.tema); } catch { /* vale hasta recargar */ }
    dibujar();
  };
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", actualizar);
  addEventListener("storage", (e) => { if (e.key === "ace.tema") actualizar(); }); // otra pestaña
  dibujar();
}
