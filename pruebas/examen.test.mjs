import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COMPLETO, acierta, elegirPreguntas, hizoCompletoHoy, porGrupo } from "../js/examen.js";
import { Progreso } from "../js/progreso.js";
import { calcularPlan } from "../js/plan.js";

const J = (r) => JSON.parse(readFileSync(new URL(`../contenido/${r}`, import.meta.url), "utf8"));
const indice = J("indice.json");
const modulos = indice.modulos.map((m) => ({ ...m, examen: J(`${m.id}/examen.json`).preguntas.map((q) => ({ ...q, modulo: m.id })) }));
const seccion = new Map(modulos.map((m) => [m.id, m.seccion]));
const progreso = (reloj) => { const m = new Map(); return new Progreso({ getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }, () => reloj.t); };

test("el simulacro completo respeta el peso oficial, no repite y toca todos los módulos", () => {
  for (let i = 0; i < 50; i++) {
    const l = elegirPreguntas(modulos, indice.secciones);
    assert.equal(l.length, COMPLETO.preguntas);
    assert.equal(new Set(l.map((q) => q.id)).size, COMPLETO.preguntas);
    assert.deepEqual(indice.secciones.map((s) => l.filter((q) => seccion.get(q.modulo) === s.id).length), [10, 15, 15, 10]);
    assert.equal(new Set(l.map((q) => q.modulo)).size, modulos.length);
  }
});
test("si a una sección le faltan preguntas usa las que hay", () => {
  const pocos = modulos.map((m) => ({ ...m, examen: m.examen.slice(0, 1) }));
  assert.equal(elegirPreguntas(pocos, indice.secciones).length, modulos.length);
});
test("resultado por sección y corrección de varias respuestas", () => {
  const r = [{ q: { s: "a" }, ok: true }, { q: { s: "a" }, ok: false }, { q: { s: "b" }, ok: true }];
  assert.deepEqual(porGrupo(r, [{ id: "a" }, { id: "b" }, { id: "c" }], (q) => q.s), [{ id: "a", total: 2, aciertos: 1 }, { id: "b", total: 1, aciertos: 1 }]);
  assert.ok(acierta({ correcta: [0, 2] }, [2, 0]) && !acierta({ correcta: [0, 2] }, [0]) && !acierta({ correcta: 1 }, []));
});
test("el simulacro completo se guarda y marca la meta del día", () => {
  const reloj = { t: new Date(2026, 11, 23, 10).getTime() }, p = progreso(reloj);
  p.planear("2026-12-25");
  assert.equal(calcularPlan(p, []).simulacroHecho, false);
  p.registrarSimulacro({ modulo: COMPLETO.id, aciertos: 40, total: 50 });
  assert.equal(calcularPlan(p, []).simulacroHecho, true);
  assert.equal(p.simulacros(COMPLETO.id)[0].aciertos, 40);
  reloj.t += 86400000;
  assert.equal(hizoCompletoHoy(p), false);
});
