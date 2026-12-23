// Revisa que los JSON estén completos y que cada solución sea aceptada por el validador.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { analizar, compararComando, compararOrden, dividir } from "../js/validador.js";

const raiz = new URL("../", import.meta.url);
const leer = (r) => JSON.parse(readFileSync(new URL(r, raiz), "utf8"));
const indice = leer("contenido/indice.json"), flags = leer("contenido/flags.json");
const BLOQUES = { texto: ["parrafos"], lista: ["items"], analogia: ["texto"], aviso: ["nivel", "texto"], tabla: ["encabezados", "filas"], ruta: ["pasos"], salida: ["texto"], comando: ["id", "nombre", "para", "partes", "orden", "salida", "errores", "comprobar"] };
const TIPOS = ["comando", "fichas", "huecos", "ordenar", "diagnostico", "opcion"];

test("las secciones suman 100 % y cada módulo pertenece a una", () => {
  assert.equal(indice.secciones.reduce((s, x) => s + x.peso, 0), 100);
  for (const m of indice.modulos) assert.ok(indice.secciones.some((s) => s.id === m.seccion), m.id);
});
function revisarFichas(e) {
  const piezas = dividir(e.solucion).piezas;
  assert.ok(e.distractores.length && e.pistas.length >= 3 && e.explicacion, e.id);
  assert.ok(e.distractores.every((d) => !piezas.includes(d)), `${e.id}: un distractor es parte de la solución`);
  assert.ok(compararComando(piezas.join(" "), e.solucion).ok, e.id);
  for (const f of analizar(e.solucion).flags.keys()) assert.ok(flags[f], `flags.json no describe ${f}`);
}
for (const m of indice.modulos.filter((x) => x.disponible)) {
  const { lecciones } = leer(`contenido/${m.id}/lecciones.json`), { ejercicios } = leer(`contenido/${m.id}/ejercicios.json`);
  test(`${m.id}: lecciones completas`, () => {
    assert.equal(new Set(lecciones.map((l) => l.id)).size, lecciones.length);
    for (const l of lecciones) {
      assert.ok(l.titulo && l.objetivo && l.fuentes.length, l.id);
      assert.ok(ejercicios.some((e) => e.leccion === l.id), `${l.id} no tiene ejercicios`);
      for (const b of l.bloques) {
        assert.ok(BLOQUES[b.tipo], `${l.id}: bloque ${b.tipo}`);
        for (const c of BLOQUES[b.tipo]) assert.ok(b[c]?.length, `${l.id}/${b.id ?? b.tipo}: falta ${c}`);
        if (b.tipo === "comando") for (const p of b.partes) assert.ok(p.length === 2 && p[1], `${b.id}: parte sin explicar`);
        if (b.tipo === "tabla") for (const f of b.filas) assert.equal(f.length, b.encabezados.length, `${l.id}: tabla`);
      }
    }
  });
  test(`${m.id}: ejercicios completos y con solución válida`, () => {
    assert.equal(new Set(ejercicios.map((e) => e.id)).size, ejercicios.length);
    for (const t of TIPOS) assert.ok(ejercicios.some((e) => e.tipo === t), `falta el tipo ${t}`);
    for (const e of ejercicios) {
      assert.ok(e.titulo && e.enunciado && e.explicacion && TIPOS.includes(e.tipo), e.id);
      assert.ok(lecciones.some((l) => l.id === e.leccion), e.id);
      assert.ok(e.pistas.length >= 3, `${e.id}: pistas`);
      if (e.tipo === "comando") {
        for (const s of [e.solucion, ...(e.alternativas ?? [])]) assert.ok(compararComando(s, e.solucion, e).ok, `${e.id}: ${s}`);
        assert.ok(e.salida, e.id);
        for (const f of analizar(e.solucion).flags.keys()) assert.ok(flags[f], `flags.json no describe ${f}`);
      } else if (e.tipo === "fichas") revisarFichas(e);
      else if (e.tipo === "huecos") {
        const n = new Set(e.plantilla.match(/\{\{\d+\}\}/g));
        assert.equal(n.size, e.respuestas.length, e.id);
        e.respuestas.forEach((_, i) => assert.ok(n.has(`{{${i + 1}}}`), e.id));
      } else if (e.tipo === "ordenar") {
        const ids = e.pasos.map((p) => p.id);
        assert.ok(e.dependencias.flat().every((d) => ids.includes(d)), e.id);
        assert.deepEqual(compararOrden(ids, e.dependencias), [], e.id);
        assert.ok(compararOrden([...ids].reverse(), e.dependencias).length, e.id);
      } else {
        assert.ok([].concat(e.correcta).every((i) => e.opciones[i]), e.id);
        assert.ok(e.opciones.every((o) => o.texto && o.porque), e.id);
        if (e.tipo === "diagnostico") assert.ok(e.error, e.id);
      }
    }
  });
}
for (const m of indice.modulos.filter((x) => x.disponible)) {
  test(`${m.id}: preguntas tipo examen completas y sin pistas involuntarias`, () => {
    const { preguntas } = leer(`contenido/${m.id}/examen.json`), { lecciones } = leer(`contenido/${m.id}/lecciones.json`);
    let largas = 0;
    for (const l of lecciones) {
      assert.ok(preguntas.some((q) => q.leccion === l.id), `${l.id} no tiene preguntas tipo examen`);
      assert.ok(l.bloques.some((b) => b.enfoque === "examen"), `${l.id} no marca lo clave para el examen`);
      for (const b of l.bloques) assert.ok(["examen", "detalle", undefined].includes(b.enfoque), l.id);
    }
    for (const q of preguntas) {
      for (const c of ["titulo", "enunciado", "pregunta", "explicacion", "clave"]) assert.ok(q[c], `${q.id}: falta ${c}`);
      assert.ok(lecciones.some((l) => l.id === q.leccion) && indice.secciones.some((s) => s.id === q.seccion), q.id);
      const ok = [].concat(q.correcta), largo = q.opciones.map((o) => o.texto.length);
      assert.ok(q.opciones.length === (ok.length > 1 ? 5 : 4) && ok.every((i) => q.opciones[i]) && new Set(ok).size === ok.length, q.id);
      assert.ok(q.opciones.every((o) => o.texto && o.porque), q.id);
      assert.equal(new Set(q.opciones.map((o) => o.texto)).size, q.opciones.length, q.id);
      if (ok.length > 1) assert.match(q.pregunta, /dos|tres/, `${q.id}: debe decir cuántas elegir`);
      if (q.fuente) assert.match(q.fuente[1], /^https:\/\/docs\.cloud\.google\.com\//, q.id);
      if (ok.includes(largo.indexOf(Math.max(...largo)))) largas++;
    }
    assert.ok(largas / preguntas.length <= 0.3, `la correcta es la más larga en ${largas} de ${preguntas.length}`);
  });
}
test("práctica rápida completa y sin ids repetidos", () => {
  const r = (n) => leer(`contenido/rapida/${n}.json`);
  const { ejercicios } = r("fichas"), { tarjetas } = r("tarjetas"), { puntos } = r("autoevaluacion"), secciones = indice.secciones.map((s) => s.id);
  const modulos = indice.modulos.filter((m) => m.disponible);
  const ej = [...ejercicios, ...tarjetas, ...modulos.flatMap((m) => [...leer(`contenido/${m.id}/ejercicios.json`).ejercicios, ...leer(`contenido/${m.id}/examen.json`).preguntas])].map((x) => x.id);
  const le = [...puntos, ...modulos.flatMap((m) => leer(`contenido/${m.id}/lecciones.json`).lecciones)].map((x) => x.id);
  assert.equal(new Set(ej).size, ej.length); assert.equal(new Set(le).size, le.length);
  for (const e of ejercicios) revisarFichas(e);
  for (const t of tarjetas) assert.ok(t.pregunta && t.respuesta && t.trampa && secciones.includes(t.seccion), t.id);
  for (const s of secciones) assert.ok(puntos.some((p) => p.seccion === s), s);
  for (const [t, d] of r("glosario").terminos) assert.ok(t && d);
  for (const c of r("cursos").cursos) assert.ok(c.titulo && c.tema && Number.isInteger(c.plantilla));
  for (const a of r("arboles").arboles) {
    const vistos = new Set(), ir = (id) => {
      assert.ok(a.pasos[id] && !vistos.has(id), `${a.id}/${id}`); vistos.add(id);
      for (const o of a.pasos[id].opciones) { assert.ok(o.texto); if (o.ir) ir(o.ir); else for (const k of ["servicio", "razon", "costo", "cuidado"]) assert.ok(o.resultado[k], `${a.id}: ${o.texto}`); }
    };
    ir(a.inicio); assert.equal(vistos.size, Object.keys(a.pasos).length);
  }
});
test("no hay secretos ni datos de laboratorios", () => {
  const prohibido = [/-----BEGIN [A-Z ]*PRIVATE KEY/, /"private_key"\s*:/, new RegExp("qwik" + "labs-gcp", "i"), new RegExp("student-\\d{2}-", "i"), /[\w.]+@(gmail|hotmail|outlook)\.com/i];
  const revisar = (dir) => {
    for (const n of readdirSync(new URL(dir, raiz))) {
      if ([".git", "node_modules", ".claude"].includes(n)) continue;
      const r = dir + n;
      if (statSync(new URL(r, raiz)).isDirectory()) revisar(r + "/");
      else for (const p of prohibido) assert.doesNotMatch(readFileSync(new URL(r, raiz), "utf8"), p, r);
    }
  };
  revisar("./");
});
test("el service worker incluye todos los archivos de la app", () => {
  const sw = readFileSync(new URL("sw.js", raiz), "utf8");
  for (const f of readdirSync(new URL("js/", raiz))) assert.ok(sw.includes(`"js/${f}"`), f);
});
