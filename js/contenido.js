// Carga los JSON de /contenido. Para agregar temas no hace falta tocar este archivo.
const base = new URL("../contenido/", import.meta.url);
const memoria = new Map();

function leer(ruta) {
  if (!memoria.has(ruta)) {
    const p = fetch(new URL(ruta, base)).then((r) => {
      if (!r.ok) throw new Error(`No se pudo cargar contenido/${ruta} (${r.status}).`);
      return r.json();
    });
    p.catch(() => memoria.delete(ruta)); // permite reintentar
    memoria.set(ruta, p);
  }
  return memoria.get(ruta);
}

export const cargarIndice = () => leer("indice.json");
export const cargarFlags = () => leer("flags.json");
/** Práctica rápida: fichas, tarjetas, árboles, autoevaluación, glosario y cursos. */
export const cargarRapida = (nombre) => leer(`rapida/${nombre}.json`);

/** Las fichas y tarjetas se comportan como un módulo para "Repasar mis errores". */
async function moduloRapido() {
  const [f, t] = await Promise.all([cargarRapida("fichas"), cargarRapida("tarjetas")]);
  return {
    id: "rapida", titulo: "Práctica rápida",
    lecciones: [{ id: "fichas", titulo: "Armar comandos" }, { id: "tarjetas", titulo: "Tarjetas" }],
    ejercicios: [...f.ejercicios, ...t.tarjetas.map((x) => ({ ...x, tipo: "tarjeta", titulo: x.pregunta, leccion: "tarjetas" }))],
  };
}
export async function cargarModulo(id) {
  if (id === "rapida") return moduloRapido();
  const indice = await cargarIndice();
  const modulo = indice.modulos.find((m) => m.id === id && m.disponible);
  if (!modulo) throw new Error("Ese módulo no existe o todavía no está disponible.");
  const [l, e, x] = await Promise.all([leer(`${id}/lecciones.json`), leer(`${id}/ejercicios.json`), leer(`${id}/examen.json`)]);
  return { ...modulo, lecciones: l.lecciones, ejercicios: e.ejercicios, examen: x.preguntas.map((q) => ({ ...q, tipo: "examen" })) };
}
export async function cargarDisponibles() {
  const indice = await cargarIndice();
  return Promise.all(indice.modulos.filter((m) => m.disponible).map((m) => cargarModulo(m.id)));
}
/** Todo lo que puede volver en "Repaso": ejercicios, preguntas tipo examen, fichas y tarjetas. */
export const cargarRepasables = async () => [...(await cargarDisponibles()).map((m) => ({ ...m, ejercicios: [...m.ejercicios, ...m.examen] })), await moduloRapido()];
