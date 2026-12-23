import test from "node:test";
import assert from "node:assert/strict";
import { Progreso, fusionar, sanear } from "../js/progreso.js";
import { calcularPlan, diasEntre, sumarDias } from "../js/plan.js";

const almacen = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const DIA = 86400000;
const mod = (id, n) => ({ id, titulo: id, lecciones: Array.from({ length: n }, (_, i) => ({ id: `${id}-l${i}`, titulo: `L${i}` })), examen: Array.from({ length: n }, (_, i) => ({ id: `${id}-x${i}`, leccion: `${id}-l${i}` })) });
const nuevo = (examen, inicio = new Date(2026, 11, 23, 9)) => { const r = { t: inicio.getTime() }; const p = new Progreso(almacen(), () => (r.t += 1)); if (examen) p.planear(examen); return [p, r]; };

test("cuenta días aunque cambie el horario o el año", () => {
  assert.equal(diasEntre("2026-12-23", "2027-01-20"), 28);
  assert.equal(diasEntre("2026-03-01", "2026-11-10"), 254);
  assert.equal(sumarDias("2026-12-31", 1), "2027-01-01");
});
test("sin fecha no hay plan, y una fecha imposible se rechaza", () => {
  const [p] = nuevo();
  p.planear("2027-02-31"); p.planear("");
  assert.equal(calcularPlan(p, [mod("a", 3)]), null);
});
test("reparte todo antes del cierre y termina con un día ligero", () => {
  const [p] = nuevo("2027-01-15"), plan = calcularPlan(p, [mod("a", 13), { id: "b", titulo: "b" }]);
  assert.deepEqual([plan.quedan, plan.dias.length, plan.cierre, plan.sobran], [23, 23, 5, 0]);
  assert.equal(plan.dias.flatMap((d) => d.temas).length, 18);
  assert.deepEqual(plan.dias.slice(-5).map((d) => d.tipo), ["repaso", "simulacro", "repaso", "simulacro", "ligero"]);
  const n = plan.dias.slice(0, 18).map((d) => d.temas.length);
  assert.ok(Math.max(...n) - Math.min(...n) <= 1);
});
test("la meta de hoy no se mueve al avanzar y mañana se recalcula", () => {
  const [p, r] = nuevo("2026-12-30"), ms = [mod("a", 12)], ids = () => calcularPlan(p, ms).hoy.map((t) => t.l.id);
  const antes = ids();
  assert.equal(antes.length, 2);
  p.marcarLeccion(antes[0], true);
  assert.deepEqual(ids(), antes);
  assert.deepEqual(calcularPlan(p, ms).hoy.map((t) => [t.vista, t.quiz]), [[true, false], [false, false]]);
  p.registrarIntento("a-x0", { ok: false, respuesta: "x" });
  assert.equal(calcularPlan(p, ms).hoy[0].quiz, true);
  p.marcarLeccion(antes[1], true);
  r.t += DIA;
  const manana = calcularPlan(p, ms);
  assert.equal(manana.hoy[0].l.id, "a-l2");
  assert.deepEqual(manana.quizzes.map((q) => q.l.id), ["a-l1"]);
});
test("al pasar los días, el cierre no se encoge y los simulacros sí llegan", () => {
  const [p, r] = nuevo("2027-01-15"), tipos = [];
  for (let d = 0; d < 23; d++) { tipos.push(calcularPlan(p, [mod("a", 1)]).dias[0].tipo); r.t += DIA; }
  assert.deepEqual(tipos.slice(-5), ["repaso", "simulacro", "repaso", "simulacro", "ligero"]);
});
test("casos límite: mañana, hoy, ya pasó y todo estudiado", () => {
  assert.deepEqual(calcularPlan(nuevo("2026-12-24")[0], [mod("a", 2)]).dias.map((d) => d.tipo), ["ligero"]);
  for (const f of ["2026-12-23", "2026-12-01"]) assert.ok(calcularPlan(nuevo(f)[0], [mod("a", 2)]).quedan <= 0);
  assert.equal(calcularPlan(nuevo("2027-01-10")[0], []).dias[0].tipo, "repaso");
});
test("la fecha se combina entre dispositivos, se exporta y se borra", () => {
  const [a, r] = nuevo("2027-01-10"), [b] = nuevo("2027-01-15", new Date(r.t + 5000));
  assert.deepEqual(fusionar(a.datos, b.datos), fusionar(b.datos, a.datos));
  assert.equal(fusionar(a.datos, b.datos).plan.examen, "2027-01-15");
  const copia = a.exportar();
  a.reiniciar(); assert.equal(a.datos.plan, null);
  a.importar(copia); assert.equal(a.datos.plan.examen, "2027-01-10");
  assert.equal(sanear({ ...a.datos, plan: { examen: "<b>", fecha: 1 } }).plan, null);
});
