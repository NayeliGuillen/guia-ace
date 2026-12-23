// Progreso del estudiante. Se guarda siempre primero en este dispositivo (localStorage).
// La fusión permite estudiar en dos dispositivos sin perder avances.

const PREFIJO = "ace.progreso.v1";
const CLAVE_CUENTA = "ace.cuenta";
const MAX_HISTORIAL = 5;
const MAX_RESPUESTA = 600;

const MAX_SIMULACROS = 30;
const MAX_DIAS = 400;
const DIA = 86400000;
// Repaso espaciado: días que pasan antes de volver a preguntar, según cuántas veces seguidas se recordó.
const ESPERA = [0, 1, 3, 7, 14, 30];
const MARGEN = 4 * 3600000; // estudiar un poco más temprano que ayer también cuenta

export const vacio = () => ({ version: 1, reinicio: 0, lecciones: {}, ejercicios: {}, simulacros: {}, dias: {}, plan: null });

/** Clave del día en la hora local, por ejemplo 2026-12-23. */
export function claveDia(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const recientes = (o, max) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1].fecha - a[1].fecha || (a[0] < b[0] ? 1 : -1)).slice(0, max));

const esObjeto = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const numero = (x, max = Number.MAX_SAFE_INTEGER) => (Number.isFinite(x) && x >= 0 ? Math.min(x, max) : 0);
/** Fecha real en formato 2027-01-15. */
const fechaValida = (x) => /^\d{4}-\d\d-\d\d$/.test(x) && claveDia(new Date(`${x}T12:00:00`)) === x;
const idValido = (id) => /^[a-z0-9][a-z0-9._-]{0,60}$/i.test(id);

/** Limpia datos que vienen de fuera (archivo importado, nube o localStorage dañado). */
export function sanear(datos) {
  if (!esObjeto(datos) || !esObjeto(datos.lecciones) || !esObjeto(datos.ejercicios)) return null;
  const manana = Date.now() + 86400000; // evita que un reloj adelantado gane siempre
  const limpio = vacio();
  limpio.reinicio = numero(datos.reinicio, manana);
  for (const [id, l] of Object.entries(datos.lecciones)) {
    if (idValido(id) && esObjeto(l)) limpio.lecciones[id] = { vista: l.vista === true, fecha: numero(l.fecha, manana) };
  }
  for (const [id, e] of Object.entries(datos.ejercicios)) {
    if (!idValido(id) || !esObjeto(e)) continue;
    const historial = (Array.isArray(e.historial) ? e.historial : []).filter(esObjeto).map((h) => ({
      fecha: numero(h.fecha, manana), ok: h.ok === true, respuesta: String(h.respuesta ?? "").slice(0, MAX_RESPUESTA),
    })).slice(-MAX_HISTORIAL);
    // Los registros anteriores al repaso espaciado no traen "caja": se calcula con lo que ya se sabe.
    const pendiente = e.pendiente === true, f = numero(e.fecha, manana);
    const caja = pendiente ? 0 : Math.floor(numero(e.caja ?? (e.mejor > 0 ? 1 : 0), ESPERA.length - 1));
    limpio.ejercicios[id] = {
      intentos: numero(e.intentos), errores: numero(e.errores), mejor: numero(e.mejor, 100),
      pendiente, fecha: f, caja, proximo: numero(e.proximo ?? f + ESPERA[caja] * DIA, manana + 31 * DIA), historial,
    };
  }
  for (const [id, s] of Object.entries(esObjeto(datos.simulacros) ? datos.simulacros : {})) {
    if (!idValido(id) || !esObjeto(s) || !idValido(s.modulo) || !(numero(s.total) > 0)) continue;
    limpio.simulacros[id] = { modulo: s.modulo, aciertos: numero(s.aciertos, s.total), total: numero(s.total, 100), fecha: numero(s.fecha, manana) };
  }
  for (const [id, d] of Object.entries(esObjeto(datos.dias) ? datos.dias : {})) {
    if (/^\d{4}-\d\d-\d\d$/.test(id) && esObjeto(d)) limpio.dias[id] = { fecha: numero(d.fecha, manana) };
  }
  if (esObjeto(datos.plan) && fechaValida(datos.plan.examen)) limpio.plan = { examen: datos.plan.examen, fecha: numero(datos.plan.fecha, manana) };
  return limpio;
}

/** Une dos progresos: gana lo más reciente y se conserva el mejor puntaje. */
export function fusionar(a, b) {
  const r = vacio();
  r.reinicio = Math.max(a.reinicio, b.reinicio);
  const vigente = (x) => x && x.fecha > r.reinicio;
  for (const id of new Set([...Object.keys(a.lecciones), ...Object.keys(b.lecciones)])) {
    const op = [a.lecciones[id], b.lecciones[id]].filter(vigente).sort((x, y) => y.fecha - x.fecha);
    if (op.length) r.lecciones[id] = op[0];
  }
  for (const id of new Set([...Object.keys(a.ejercicios), ...Object.keys(b.ejercicios)])) {
    const op = [a.ejercicios[id], b.ejercicios[id]].filter(vigente).sort((x, y) => y.fecha - x.fecha);
    if (!op.length) continue;
    const porFecha = new Map(op.flatMap((e) => e.historial).filter((h) => h.fecha > r.reinicio).map((h) => [h.fecha, h]));
    r.ejercicios[id] = {
      ...op[0],
      intentos: Math.max(...op.map((e) => e.intentos)),
      errores: Math.max(...op.map((e) => e.errores)),
      mejor: Math.max(...op.map((e) => e.mejor)),
      historial: [...porFecha.values()].sort((x, y) => x.fecha - y.fecha).slice(-MAX_HISTORIAL),
    };
  }
  for (const [grupo, max] of [["simulacros", MAX_SIMULACROS], ["dias", MAX_DIAS]]) {
    for (const [id, x] of [...Object.entries(a[grupo]), ...Object.entries(b[grupo])]) {
      if (vigente(x) && !(r[grupo][id]?.fecha >= x.fecha)) r[grupo][id] = x;
    }
    r[grupo] = recientes(r[grupo], max);
  }
  r.plan = [a.plan, b.plan].filter(vigente).sort((x, y) => y.fecha - x.fecha || (x.examen < y.examen ? 1 : -1))[0] ?? null;
  return r;
}

export class Progreso {
  constructor(almacen, ahora = () => Date.now()) {
    this.almacen = almacen;
    this.ahora = ahora;
    this.oyentes = new Set();
    this.falloGuardado = false;
    this.cuenta = this.#leerCrudo(CLAVE_CUENTA) || null;
    this.datos = this.#leer(this.cuenta);
  }
  #clave(cuenta) { return cuenta ? `${PREFIJO}.${cuenta}` : PREFIJO; }
  #leerCrudo(clave) { try { return this.almacen.getItem(clave); } catch { return null; } }
  #leer(cuenta) {
    try { return sanear(JSON.parse(this.#leerCrudo(this.#clave(cuenta)))) ?? vacio(); } catch { return vacio(); }
  }
  #guardar(local = true) {
    try { this.almacen.setItem(this.#clave(this.cuenta), JSON.stringify(this.datos)); this.falloGuardado = false; }
    catch { this.falloGuardado = true; }
    for (const f of this.oyentes) f({ local });
  }
  alCambiar(f) { this.oyentes.add(f); }

  leccion(id) { return this.datos.lecciones[id]; }
  ejercicio(id) { return this.datos.ejercicios[id]; }

  marcarLeccion(id, vista) {
    this.datos.lecciones[id] = { vista, fecha: this.ahora() };
    this.#anotarDia();
    this.#guardar();
  }
  registrarIntento(id, { ok, respuesta, puntos = 0 }) {
    const e = this.datos.ejercicios[id] ?? { intentos: 0, errores: 0, mejor: 0, pendiente: false, caja: 0, proximo: 0, historial: [] };
    const fecha = this.ahora();
    // Repetir algo antes de tiempo no sube de nivel: se mide lo que se recuerda después de unos días.
    const sube = ok && (e.caja === 0 || fecha >= e.proximo);
    const caja = !ok ? 0 : sube ? Math.min(ESPERA.length - 1, e.caja + 1) : e.caja;
    const proximo = !ok ? fecha : sube ? fecha + ESPERA[caja] * DIA - MARGEN : e.proximo;
    this.datos.ejercicios[id] = {
      intentos: e.intentos + 1, errores: e.errores + (ok ? 0 : 1),
      mejor: ok ? Math.max(e.mejor, puntos) : e.mejor,
      pendiente: !ok, fecha, caja, proximo,
      historial: [...e.historial, { fecha, ok, respuesta: String(respuesta).slice(0, MAX_RESPUESTA) }].slice(-MAX_HISTORIAL),
    };
    this.#anotarDia();
    this.#guardar();
  }
  registrarSimulacro({ modulo, aciertos, total }) {
    const fecha = this.ahora();
    this.datos.simulacros = recientes({ ...this.datos.simulacros, [`s${fecha}`]: { modulo, aciertos, total, fecha } }, MAX_SIMULACROS);
    this.#anotarDia();
    this.#guardar();
  }
  /** Guarda la fecha del examen que usa el plan diario. */
  planear(examen) {
    if (!fechaValida(examen)) return;
    this.datos.plan = { examen, fecha: this.ahora() };
    this.#guardar();
  }
  simulacros(modulo) {
    return Object.values(this.datos.simulacros).filter((s) => s.modulo === modulo).sort((a, b) => b.fecha - a.fecha);
  }
  #anotarDia() {
    const fecha = this.ahora();
    this.datos.dias[claveDia(fecha)] = { fecha };
  }
  /** Días seguidos de estudio. Si hoy aún no estudias, cuenta hasta ayer. */
  racha() {
    const d = new Date(this.ahora());
    d.setHours(12, 0, 0, 0);
    let n = 0;
    if (!this.datos.dias[claveDia(d)]) d.setDate(d.getDate() - 1);
    for (; this.datos.dias[claveDia(d)]; d.setDate(d.getDate() - 1)) n++;
    return n;
  }
  /** Ya resuelto y con la fecha de repaso cumplida. */
  toca(id) {
    const e = this.ejercicio(id);
    return !!e && !e.pendiente && e.caja > 0 && e.proximo <= this.ahora();
  }
  reiniciar() {
    this.datos = { ...vacio(), reinicio: this.ahora() };
    this.#guardar();
  }
  mezclar(otros, local = true) {
    this.datos = fusionar(this.datos, otros);
    this.#guardar(local);
  }
  /** Al entrar con una cuenta se le suma lo avanzado sin sesión. Cada cuenta guarda su progreso aparte. */
  entrar(uid) {
    if (this.cuenta === uid) return;
    const sinSesion = this.cuenta ? vacio() : this.datos;
    const venia = !this.cuenta;
    this.cuenta = uid;
    this.datos = fusionar(this.#leer(uid), sinSesion);
    try {
      this.almacen.setItem(this.#clave(uid), JSON.stringify(this.datos));
      this.almacen.setItem(CLAVE_CUENTA, uid);
      if (venia) this.almacen.removeItem(this.#clave(null));
    } catch { this.falloGuardado = true; }
    this.#guardar(false);
  }
  salir() {
    this.cuenta = null;
    try { this.almacen.removeItem(CLAVE_CUENTA); } catch { /* sin almacenamiento */ }
    this.datos = this.#leer(null);
    this.#guardar(false);
  }
  exportar() { return JSON.stringify({ app: "ruta-ace", exportado: new Date(this.ahora()).toISOString(), ...this.datos }, null, 2); }
  importar(texto) {
    let datos;
    try { datos = sanear(JSON.parse(texto)); } catch { datos = null; }
    if (!datos) throw new Error("El archivo no es un progreso válido de esta página.");
    // Un respaldo no debe borrar lo actual, y restaurarlo debe funcionar incluso tras "Borrar progreso".
    datos.reinicio = 0;
    if (this.datos.reinicio) {
      const minimo = this.datos.reinicio + 1;
      for (const x of [...Object.values(datos.lecciones), ...Object.values(datos.ejercicios), ...Object.values(datos.simulacros), ...Object.values(datos.dias), ...(datos.plan ? [datos.plan] : [])]) x.fecha = Math.max(x.fecha, minimo);
    }
    this.mezclar(datos);
    return { lecciones: Object.keys(datos.lecciones).length, ejercicios: Object.keys(datos.ejercicios).length };
  }
}

/** Cuánto vale una pregunta tipo examen: 50, 75 y 100 % al recordarla en días distintos. */
export const maestria = (e) => (e ? [0, 50, 75, 100][Math.min(3, e.caja)] : 0);
export const preparacion = (progreso, preguntas) => (preguntas.length
  ? Math.round(preguntas.reduce((s, q) => s + maestria(progreso.ejercicio(q.id)), 0) / preguntas.length) : 0);

/** Resumen de un grupo de lecciones y ejercicios. */
export function resumir(progreso, lecciones, ejercicios) {
  const hechos = ejercicios.map((e) => progreso.ejercicio(e.id)).filter(Boolean);
  const resueltos = hechos.filter((e) => e.mejor > 0).length;
  const vistas = lecciones.filter((l) => progreso.leccion(l.id)?.vista).length;
  const fechas = [...hechos.map((e) => e.fecha), ...lecciones.map((l) => progreso.leccion(l.id)?.fecha ?? 0)];
  const total = lecciones.length + ejercicios.length;
  return {
    vistas, lecciones: lecciones.length, resueltos, ejercicios: ejercicios.length,
    puntaje: hechos.length ? Math.round(hechos.reduce((s, e) => s + e.mejor, 0) / hechos.length) : null,
    pendientes: hechos.filter((e) => e.pendiente).length,
    ultimo: Math.max(0, ...fechas),
    avance: total ? Math.round((100 * (vistas + resueltos)) / total) : 0,
  };
}
