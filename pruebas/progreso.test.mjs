import test from "node:test";
import assert from "node:assert/strict";
import { Progreso, fusionar, maestria, preparacion, sanear, vacio } from "../js/progreso.js";

const almacen = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m }; };
const reloj = (t = 1000) => () => (t += 10);

test("guarda, recupera y marca errores pendientes hasta resolverlos", () => {
  const a = almacen(), t = reloj(), p = new Progreso(a, t);
  p.marcarLeccion("l01", true);
  p.registrarIntento("e1", { ok: false, respuesta: "x" });
  assert.equal(p.ejercicio("e1").pendiente, true);
  p.registrarIntento("e1", { ok: true, respuesta: "y", puntos: 85 });
  const q = new Progreso(a, t);
  assert.equal(q.leccion("l01").vista, true);
  assert.deepEqual([q.ejercicio("e1").pendiente, q.ejercicio("e1").mejor, q.ejercicio("e1").errores, q.ejercicio("e1").historial.length], [false, 85, 1, 2]);
});
test("fusiona dos dispositivos sin perder avances, en cualquier orden", () => {
  const t = reloj(), a = new Progreso(almacen(), t), b = new Progreso(almacen(), t);
  a.marcarLeccion("l01", true); a.registrarIntento("e1", { ok: true, respuesta: "a", puntos: 100 });
  b.marcarLeccion("l02", true); b.registrarIntento("e1", { ok: false, respuesta: "b" });
  const r = fusionar(a.datos, b.datos);
  assert.deepEqual(r, { ...fusionar(b.datos, a.datos), lecciones: r.lecciones, ejercicios: r.ejercicios });
  assert.deepEqual(fusionar(b.datos, a.datos).ejercicios, r.ejercicios);
  assert.equal(Object.keys(r.lecciones).length, 2);
  assert.deepEqual([r.ejercicios.e1.mejor, r.ejercicios.e1.pendiente, r.ejercicios.e1.historial.length], [100, true, 2]);
  assert.deepEqual(fusionar(r, r), r);
});
test("borrar en un dispositivo no revive datos del otro", () => {
  const t = reloj(), a = new Progreso(almacen(), t);
  a.marcarLeccion("l01", true);
  const viejo = structuredClone(a.datos);
  a.reiniciar(); a.mezclar(viejo);
  assert.deepEqual(a.datos.lecciones, {});
});
test("cada cuenta guarda su progreso aparte", () => {
  const a = almacen(), p = new Progreso(a, reloj());
  p.marcarLeccion("l01", true);
  p.entrar("ana");
  assert.ok(p.leccion("l01"));
  p.salir();
  assert.equal(p.leccion("l01"), undefined);
  p.entrar("beto");
  assert.equal(p.leccion("l01"), undefined);
  p.salir(); p.entrar("ana");
  assert.ok(new Progreso(a).leccion("l01"));
});
test("exportar e importar, también después de borrar", () => {
  const t = reloj(), p = new Progreso(almacen(), t);
  p.marcarLeccion("l01", true); p.registrarIntento("e1", { ok: true, respuesta: "r", puntos: 90 });
  const copia = p.exportar();
  p.reiniciar();
  assert.deepEqual(p.importar(copia), { lecciones: 1, ejercicios: 1 });
  assert.ok(p.leccion("l01").vista);
  assert.equal(p.ejercicio("e1").mejor, 90);
});
test("rechaza o limpia datos inválidos", () => {
  const p = new Progreso(almacen(), reloj());
  for (const x of ["no es json", "[]", "{}", "null", '{"lecciones":[],"ejercicios":{}}']) assert.throws(() => p.importar(x), /no es un progreso válido/);
  const r = sanear({ lecciones: { "<img>": { vista: true, fecha: 1 }, l01: { vista: "sí", fecha: 9e99 } }, ejercicios: { e1: { mejor: 900, historial: "x" } } });
  assert.deepEqual(Object.keys(r.lecciones), ["l01"]);
  assert.equal(r.lecciones.l01.vista, false);
  assert.ok(r.lecciones.l01.fecha < 9e15);
  assert.equal(r.ejercicios.e1.mejor, 100);
  const a = almacen(); a.setItem("ace.progreso.v1", "{roto");
  assert.deepEqual(new Progreso(a).datos, vacio());
});
test("avisa si el navegador no puede guardar", () => {
  const p = new Progreso({ getItem: () => null, setItem: () => { throw new Error("lleno"); }, removeItem() {} });
  p.marcarLeccion("l01", true);
  assert.ok(p.falloGuardado);
});

const DIA = 86400000;
test("el repaso espaciado solo sube al recordar en días distintos", () => {
  let t = new Date(2026, 0, 10, 12).getTime();
  const p = new Progreso(almacen(), () => t), bien = () => p.registrarIntento("x1", { ok: true, respuesta: "a", puntos: 100 });
  assert.equal(maestria(p.ejercicio("x1")), 0);
  p.registrarIntento("x1", { ok: false, respuesta: "b" });
  assert.deepEqual([preparacion(p, [{ id: "x1" }]), p.toca("x1")], [0, false]);
  bien(); bien(); bien();
  assert.deepEqual([maestria(p.ejercicio("x1")), p.toca("x1")], [50, false]);
  t += DIA; assert.ok(p.toca("x1")); bien();
  assert.deepEqual([maestria(p.ejercicio("x1")), p.toca("x1")], [75, false]);
  t += 3 * DIA; bien();
  assert.equal(preparacion(p, [{ id: "x1" }, { id: "x2" }]), 50);
  p.registrarIntento("x1", { ok: false, respuesta: "b" });
  assert.equal(maestria(p.ejercicio("x1")), 0);
});
test("la racha cuenta días seguidos y tolera que hoy aún no estudies", () => {
  let t = new Date(2026, 1, 27, 9).getTime();
  const p = new Progreso(almacen(), () => t);
  assert.equal(p.racha(), 0);
  for (let i = 0; i < 3; i++) { p.marcarLeccion("l01", true); t += DIA; }
  assert.equal(p.racha(), 3);
  t += DIA;
  assert.equal(p.racha(), 0);
});
test("simulacros y racha se combinan, se exportan y se borran", () => {
  let t = new Date(2026, 0, 10, 12).getTime();
  const a = new Progreso(almacen(), () => (t += 5)), b = new Progreso(almacen(), () => (t += 5));
  a.registrarSimulacro({ modulo: "modulo-01", aciertos: 9, total: 15 });
  b.registrarSimulacro({ modulo: "modulo-01", aciertos: 12, total: 15 });
  assert.deepEqual(fusionar(a.datos, b.datos), fusionar(b.datos, a.datos));
  a.mezclar(b.datos);
  assert.deepEqual(a.simulacros("modulo-01").map((s) => s.aciertos), [12, 9]);
  assert.deepEqual(sanear(JSON.parse(JSON.stringify(a.datos))), a.datos);
  const copia = a.exportar();
  a.reiniciar();
  assert.deepEqual([a.simulacros("modulo-01").length, a.racha()], [0, 0]);
  a.importar(copia);
  assert.deepEqual([a.simulacros("modulo-01").length, a.racha()], [2, 1]);
});
test("acepta el progreso guardado antes del repaso espaciado", () => {
  const e = { intentos: 1, errores: 0, mejor: 100, pendiente: false, fecha: 1000, historial: [] };
  const r = sanear({ version: 1, reinicio: 0, lecciones: {}, ejercicios: { a: e, b: { ...e, mejor: 0, pendiente: true } } });
  assert.deepEqual([r.ejercicios.a.caja, r.ejercicios.a.proximo, r.ejercicios.b.caja], [1, 1000 + DIA, 0]);
  assert.deepEqual([r.simulacros, r.dias], [{}, {}]);
});
