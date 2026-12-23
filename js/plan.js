// Plan diario: reparte lo que falta entre los días que quedan. Se recalcula cada día, sin "días atrasados".
import { claveDia } from "./progreso.js";
import { hizoCompletoHoy } from "./examen.js";
import { esc, nodo } from "./util.js";

export const LECCIONES_ESTIMADAS = 5; // para los módulos que aún no se publican
const aFecha = (clave) => { const [a, m, d] = clave.split("-").map(Number); return new Date(a, m - 1, d, 12); };
export const sumarDias = (clave, n) => { const d = aFecha(clave); d.setDate(d.getDate() + n); return claveDia(d); };
export const diasEntre = (a, b) => Math.round((aFecha(b) - aFecha(a)) / 86400000);
const conQuiz = (m, l, progreso) => m.examen.filter((q) => q.leccion === l.id).every((q) => progreso.ejercicio(q.id));

/**
 * modulos: los del índice, y los publicados con sus lecciones y preguntas.
 * Devuelve null si no hay fecha. Las lecciones vistas hoy siguen contando para hoy, así la meta no se mueve al avanzar.
 */
export function calcularPlan(progreso, modulos) {
  const examen = progreso.datos.plan?.examen;
  if (!examen) return null;
  const hoy = claveDia(progreso.ahora()), quedan = diasEntre(hoy, examen);
  if (quedan <= 0) return { examen, quedan, dias: [], hoy: [], quizzes: [] };
  const vistaHoy = (l) => { const v = progreso.leccion(l.id); return !!v?.vista && claveDia(v.fecha) === hoy; };
  const publicadas = modulos.filter((m) => m.lecciones).flatMap((m) => m.lecciones.map((l) => ({ m, l })));
  const faltan = publicadas.filter(({ l }) => !progreso.leccion(l.id)?.vista);
  const hechasHoy = publicadas.filter(({ l }) => vistaHoy(l));
  const futuras = modulos.filter((m) => !m.lecciones).flatMap((m) => Array.from({ length: LECCIONES_ESTIMADAS }, () => ({ m })));
  const cola = [...hechasHoy, ...faltan, ...futuras];
  // Los últimos días (cerca del 20 %) son para simulacros y repaso, no para temas nuevos.
  // Se calcula con la duración total del plan: si se usaran los días que quedan, el cierre se encogería y el simulacro nunca llegaría.
  const total = Math.max(quedan, diasEntre(claveDia(progreso.datos.plan.fecha), examen));
  const cierre = Math.min(quedan, Math.max(1, Math.min(5, Math.round(total * 0.2)))), estudio = quedan - cierre;
  const dias = [];
  let i = 0;
  for (let d = 0; d < quedan; d++) {
    const fecha = sumarDias(hoy, d), alFinal = quedan - d; // 1 = el día anterior al examen
    if (d < estudio) {
      const n = Math.ceil((cola.length - i) / (estudio - d));
      dias.push({ fecha, tipo: n ? "estudio" : "repaso", temas: cola.slice(i, i + n) });
      i += n;
    } else dias.push({ fecha, tipo: alFinal === 1 ? "ligero" : alFinal % 2 === 0 ? "simulacro" : "repaso", temas: [] });
  }
  const deHoy = (dias[0].temas ?? []).filter((t) => t.l).map((t) => ({ ...t, vista: vistaHoy(t.l), quiz: conQuiz(t.m, t.l, progreso) }));
  // Un quiz que se quedó sin hacer no se pierde: vuelve a aparecer.
  const quizzes = publicadas.filter(({ m, l }) => progreso.leccion(l.id)?.vista && !vistaHoy(l) && !conQuiz(m, l, progreso));
  return { examen, quedan, cierre, simulacroHecho: hizoCompletoHoy(progreso), dias, hoy: deHoy, quizzes: quizzes.slice(0, 3), porDia: dias[0].temas.length, sinPublicar: futuras.length > 0, sobran: cola.length - i };
}

const largo = (clave, o = { weekday: "long", day: "numeric", month: "long" }) => aFecha(clave).toLocaleDateString("es", o);
const TIPO = {
  repaso: ["Repaso", "Resuelve tus errores y practica lo que menos recuerdas."],
  simulacro: ["Simulacro", "Haz el simulacro completo con reloj y lee la explicación de cada falla."],
  ligero: ["Repaso ligero", "Solo tarjetas y errores. Prepara tu identificación y duerme bien."],
};
const paso = (hecho, texto, url) => `<li class="${hecho ? "hecho" : ""}"><span class="casilla" aria-hidden="true">${hecho ? "✓" : ""}</span><a href="${url}">${esc(texto)}</a>${hecho ? '<span class="oculto"> (hecho)</span>' : ""}</li>`;

/** Metas de hoy. Se marcan solas al leer, responder y repasar. */
export function metasDeHoy(plan, porRepasar) {
  const metas = plan.hoy.flatMap(({ m, l, vista, quiz }) => [
    paso(vista, `Leer: ${l.titulo}`, `#/leccion/${m.id}/${l.id}`),
    paso(quiz, `Quiz tipo examen: ${l.titulo}`, `#/examen/${m.id}/practica/${l.id}`)]);
  for (const { m, l } of plan.quizzes) metas.push(paso(false, `Quiz que quedó pendiente: ${l.titulo}`, `#/examen/${m.id}/practica/${l.id}`));
  if (plan.dias[0]?.tipo === "simulacro") metas.push(paso(plan.simulacroHecho, "Hacer el simulacro completo (2 horas)", "#/examen/completo"));
  metas.push(paso(!porRepasar, porRepasar ? `Repasar ${porRepasar} ${porRepasar === 1 ? "pregunta" : "preguntas"}` : "Repaso al día", "#/errores"));
  return `<ul class="metas">${metas.join("")}</ul>`;
}
const cuenta = (n) => (n === 1 ? "Falta 1 día" : `Faltan ${n} días`);

export function tarjetaHoy(plan, porRepasar) {
  if (!plan) return `<section class="hoy"><h2>Tu plan diario</h2><p>Elige la fecha de tu examen, o la fecha límite que te pusiste, y sabrás qué estudiar cada día.</p><p><a class="boton" href="#/plan">Crear mi plan</a></p></section>`;
  if (plan.quedan <= 0) return `<section class="hoy"><h2>Llegó la fecha de tu examen</h2><p>¿Cambió la fecha? Elige otra y el plan se acomoda.</p><p><a class="boton" href="#/plan">Cambiar fecha</a></p></section>`;
  return `<section class="hoy"><h2>Para hoy</h2><p class="nota">${cuenta(plan.quedan)} para el ${largo(plan.examen, { day: "numeric", month: "long" })}.</p>${metasDeHoy(plan, porRepasar)}<p><a href="#/plan">Ver el plan completo</a></p></section>`;
}

export function vistaPlan(progreso, modulos, porRepasar, alGuardar) {
  const plan = calcularPlan(progreso, modulos), hoy = claveDia(progreso.ahora());
  const temas = (d) => {
    if (d.tipo !== "estudio") return `<p>${TIPO[d.tipo][1]}</p>`;
    const grupos = new Map();
    for (const t of d.temas) grupos.set(t.m, [...(grupos.get(t.m) ?? []), t.l]);
    return [...grupos].map(([m, ls]) => (ls[0]
      ? `<p><strong>${esc(m.titulo)}:</strong> ${ls.map((l) => `<a href="#/leccion/${m.id}/${l.id}">${esc(l.titulo)}</a>`).join(", ")}</p>`
      : `<p><strong>${esc(m.titulo)}</strong> <span class="nota">Próximamente</span></p>`)).join("");
  };
  const fila = (d, i) => `<li class="${i ? "" : "vista"}"><h3>${i ? esc(largo(d.fecha)) : "Hoy"}${d.tipo === "estudio" ? "" : `: ${TIPO[d.tipo][0].toLowerCase()}`}</h3>${temas(d)}</li>`;
  const el = nodo(`<div><nav class="migas"><a href="#/">Módulos</a></nav><h1 tabindex="-1">Plan diario</h1>
    <form class="filtro"><label for="fecha-examen">Fecha del examen o fecha límite</label><input id="fecha-examen" type="date" required min="${sumarDias(hoy, 1)}" max="${sumarDias(hoy, 730)}" value="${plan?.examen ?? ""}"><button class="principal">${plan ? "Cambiar" : "Crear plan"}</button></form>
    <p class="nota">Si solo tienes una fecha límite, elige unos días antes. Así te queda margen si no encuentras lugar o necesitas mover la cita.</p>
    ${plan?.quedan > 0 ? `
      <section class="hoy"><h2>Para hoy</h2><p>${cuenta(plan.quedan)}. ${plan.porDia > 6 ? `Hoy te tocan ${plan.porDia} lecciones, que son muchas. Si puedes, mueve la fecha.` : "El plan se vuelve a repartir cada día según lo que ya hiciste."}</p>${metasDeHoy(plan, porRepasar)}</section>
      ${plan.sobran > 0 ? '<p class="aviso alerta">Ya no alcanza el tiempo para temas nuevos. Repasa lo que ya viste o mueve la fecha.</p>' : ""}
      <section><h2>Los próximos días</h2>${plan.sinPublicar ? `<p class="nota">Los módulos que dicen “Próximamente” se calculan con ${LECCIONES_ESTIMADAS} lecciones cada uno.</p>` : ""}
        <ol class="estaciones calendario">${plan.dias.map(fila).join("")}<li class="meta"><h3>${esc(largo(plan.examen))}: examen</h3></li></ol></section>`
      : plan ? "<p>Esa fecha ya llegó. Elige una nueva para volver a armar el plan.</p>" : ""}
    <section><h2>Cómo se arma</h2><p>Reparte las lecciones que te faltan entre los días que quedan. Los últimos días no traen temas nuevos: alternan simulacro y repaso, y el día anterior es ligero.</p>
      <p>Si no apruebas, Google pide esperar 14 días para el segundo intento y 60 días más para el tercero. Tenlo en cuenta al reservar. <a href="https://cloud.google.com/certification/terms" target="_blank" rel="noopener">Ver las condiciones oficiales</a></p></section></div>`);
  el.querySelector("form").onsubmit = (ev) => { ev.preventDefault(); progreso.planear(el.querySelector("input").value); alGuardar(); };
  return el;
}
