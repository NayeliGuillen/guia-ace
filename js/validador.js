// Analiza y compara comandos de terminal. No usa el DOM: también corre en Node (ver /pruebas).

// Flags que no llevan valor. Los que aparezcan sin valor en la solución se añaden solos.
const SIN_VALOR = new Set([
  "--global", "--quiet", "-q", "--tunnel-through-iap", "--internal-ip", "--allow-global-access",
  "--global-health-checks", "--help", "--no-address", "--troubleshoot", "--effective", "--enabled", "--available", "--force", "--set-as-default", "--dataset", "-s", "-I", "-v",
]);
// Flags cuyo valor es una lista separada por comas: el orden de los elementos no importa.
const LISTAS = new Set([
  "--tags", "--instances", "--health-checks", "--source-ranges", "--allow", "--rules",
  "--target-tags", "--named-ports", "--ports", "--labels", "--asset-types", "--filter-projects",
]);
// Flags cuyo valor no distingue mayúsculas de minúsculas.
const SIN_MAYUSCULAS = new Set([
  "--load-balancing-scheme", "--protocol", "--action", "--direction", "--ip-protocol",
  "--network-tier", "--ip-version", "--allow", "--rules",
]);
// Valores que gcloud asume cuando no se escribe el flag.
const POR_DEFECTO = {
  "gcloud compute firewall-rules create": {
    "--direction": "INGRESS", "--network": "default", "--priority": "1000", "--source-ranges": "0.0.0.0/0",
  },
  "gcloud compute http-health-checks create": { "--port": "80", "--request-path": "/" },
  "gcloud compute health-checks create http": { "--port": "80", "--request-path": "/" },
  "gcloud compute health-checks create tcp": { "--port": "80" },
  "gcloud compute backend-services create": { "--load-balancing-scheme": "EXTERNAL" },
  "gcloud compute forwarding-rules create": { "--load-balancing-scheme": "EXTERNAL" },
};
const ALCANCES = ["--global", "--region", "--zone"];

/** Divide el texto como lo haría la terminal: respeta comillas, \ y espacios extra. */
export function dividir(texto) {
  const avisos = [], errores = [], piezas = [];
  let t = texto.replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").trim();
  if (/[“”‘’]/.test(t)) {
    t = t.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
    avisos.push("Cambié las comillas tipográficas por comillas rectas. En una terminal real debes escribir las rectas.");
  }
  if (/(^|\s)[—–]+(?=[a-z])/.test(t)) {
    t = t.replace(/(^|\s)[—–]+(?=[a-z])/g, "$1--");
    avisos.push("Tu teclado convirtió `--` en un guion largo. Lo acepté, pero en una terminal real fallaría.");
  }
  t = t.replace(/^\$\s+/, "");
  if (/\\[ \t]+\n/.test(t)) {
    t = t.replace(/\\[ \t]+\n/g, "\\\n");
    avisos.push("Había espacios después de `\\`. Lo acepté, pero en una terminal real `\\` debe ser el último carácter de la línea.");
  }
  if (/\\$/.test(t)) {
    t = t.replace(/\s*\\$/, "");
    avisos.push("La última línea no necesita `\\`, porque el comando termina ahí.");
  }

  let actual = "", hayPieza = false, comilla = null, linea = 1;
  const cerrar = () => { if (hayPieza) piezas.push(actual); actual = ""; hayPieza = false; };
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comilla) {
      if (c === comilla) comilla = null;
      else if (c === "\\" && comilla === '"' && /["\\$`\n]/.test(t[i + 1] ?? "")) { i++; if (t[i] !== "\n") actual += t[i]; }
      else actual += c;
    } else if (c === '"' || c === "'") { comilla = c; hayPieza = true; }
    else if (c === "\\") {
      i++;
      // Tolerante a propósito: une siempre las líneas con un espacio, aunque falte antes de "\".
      if (t[i] === "\n") { cerrar(); linea++; } else if (i < t.length) { actual += t[i]; hayPieza = true; }
    } else if (c === "\n") {
      cerrar();
      if (t.slice(i).trim() && piezas.length) errores.push(`Falta \`\\\` al final de la línea ${linea}. Sin él, la terminal cree que el comando terminó ahí.`);
      linea++;
      while (/\s/.test(t[i + 1] ?? "")) i++;
    } else if (/\s/.test(c)) cerrar();
    else { actual += c; hayPieza = true; }
  }
  if (comilla) errores.push(`Abriste una comilla ${comilla} y no la cerraste.`);
  cerrar();
  return { piezas, avisos, errores };
}

/** Separa un comando en palabras (posición fija) y flags (cualquier orden). */
export function analizar(texto, sinValorExtra = []) {
  const { piezas, avisos, errores } = dividir(texto);
  const sinValor = new Set([...SIN_VALOR, ...sinValorExtra]);
  const palabras = [], flags = new Map();
  const esGcloud = piezas[0] === "gcloud";
  for (let i = 0; i < piezas.length; i++) {
    const p = piezas[i];
    if (!/^--?[a-zA-Z]/.test(p)) {
      if (p.length > 1 && p.endsWith(",")) errores.push(`No dejes un espacio después de la coma en \`${p}\`: la lista va pegada, como \`a,b,c\`.`);
      palabras.push(p);
      continue;
    }
    if (esGcloud && /^-[a-zA-Z]{2,}/.test(p)) {
      errores.push(`\`${p.split("=")[0]}\` lleva dos guiones: \`-${p.split("=")[0]}\`.`);
    }
    const corte = p.indexOf("=");
    let nombre = corte > 0 ? p.slice(0, corte) : p;
    if (esGcloud && /^-[a-zA-Z]{2,}/.test(nombre)) nombre = "-" + nombre;
    let valor = corte > 0 ? p.slice(corte + 1) : null;
    if (corte < 0 && !sinValor.has(nombre)) {
      const sig = piezas[i + 1];
      if (sig !== undefined && !/^--?[a-zA-Z]/.test(sig)) { valor = sig; i++; }
    }
    if (flags.has(nombre)) errores.push(`Escribiste \`${nombre}\` más de una vez.`);
    flags.set(nombre, { valor });
  }
  return { palabras, flags, avisos, errores };
}

function normalizarValor(nombre, valor) {
  if (valor === null) return null;
  let v = valor.trim();
  if (SIN_MAYUSCULAS.has(nombre)) v = v.toUpperCase();
  if (nombre === "--ports") v = v.replace(/\b(\d+)-\1\b/g, "$1");
  if (LISTAS.has(nombre)) v = v.split(",").map((x) => x.trim()).filter(Boolean).sort().join(",");
  return v;
}

function canonizar(cmd) {
  const f = new Map(cmd.flags);
  // --action=ALLOW --rules=X equivale a --allow=X
  if (f.has("--action") && f.has("--rules") && f.get("--action").valor?.toUpperCase() === "ALLOW") {
    f.set("--allow", { valor: f.get("--rules").valor });
    f.delete("--action"); f.delete("--rules");
  }
  const texto = cmd.palabras.join(" ");
  for (const [prefijo, valores] of Object.entries(POR_DEFECTO)) {
    if (!(texto + " ").startsWith(prefijo + " ")) continue;
    for (const [nombre, valor] of Object.entries(valores)) {
      if (nombre === "--source-ranges" && f.has("--source-tags")) continue;
      if (!f.has(nombre)) f.set(nombre, { valor, implicito: true });
    }
  }
  return f;
}

/** Distancia de edición, para reconocer errores de tecleo. */
export function distancia(a, b) {
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) {
      nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    fila = nueva;
  }
  return fila[b.length];
}
const seParecen = (a, b) => a !== b && Math.min(a.length, b.length) > 3 && distancia(a, b) <= 2;

function compararPalabras(dadas, esperadas) {
  const n = dadas.length, m = esperadas.length;
  const d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  const costo = (a, b) => (a === b ? 0 : seParecen(a, b) ? 0.8 : 1.5);
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + costo(dadas[i - 1], esperadas[j - 1]));
  }
  const problemas = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + costo(dadas[i - 1], esperadas[j - 1])) {
      const a = dadas[i - 1], b = esperadas[j - 1];
      if (a !== b) {
        problemas.unshift({ tipo: "cambia", texto: seParecen(a, b)
          ? `Revisa la ortografía de \`${a}\`. ¿Quisiste escribir \`${b}\`?`
          : `\`${a}\` no es lo que va ${j > 1 ? `después de \`${esperadas[j - 2]}\`` : "al inicio"}.` });
      }
      i--; j--;
    } else if (j > 0 && d[i][j] === d[i][j - 1] + 1) {
      problemas.unshift({ tipo: "falta", texto: `Falta \`${esperadas[j - 1]}\` ${j > 1 ? `después de \`${esperadas[j - 2]}\`` : "al inicio"}.` });
      j--;
    } else {
      problemas.unshift({ tipo: "sobra", texto: `Sobra \`${dadas[i - 1]}\`.` });
      i--;
    }
  }
  return problemas;
}

function compararUna(entrada, solucion, { opcionales = {}, descripciones = {} } = {}) {
  const esperado = analizar(solucion);
  const sinValor = [...esperado.flags].filter(([, f]) => f.valor === null).map(([n]) => n);
  const dado = analizar(entrada, sinValor);
  const problemas = dado.errores.map((texto) => ({ tipo: "forma", texto }));
  problemas.push(...compararPalabras(dado.palabras, esperado.palabras));

  const fd = canonizar(dado), fe = canonizar(esperado);
  const explica = (n) => (descripciones[n] ? `: ${descripciones[n]}` : "");
  const faltan = [...fe.keys()].filter((n) => !fd.has(n) || (fd.get(n).implicito && !fe.get(n).implicito
    && normalizarValor(n, fd.get(n).valor) !== normalizarValor(n, fe.get(n).valor)));
  let sobran = [...fd.keys()].filter((n) => !fe.has(n));

  // Un flag opcional se acepta si su valor está entre los permitidos (o si se permite cualquiera con "*").
  sobran = sobran.filter((n) => {
    const permitidos = opcionales[n];
    if (!permitidos) return true;
    return !(permitidos.includes("*") || permitidos.some((v) => normalizarValor(n, v) === normalizarValor(n, fd.get(n).valor)));
  });

  for (const n of [...faltan]) {
    const parecido = sobran.find((s) => seParecen(s, n));
    const alcance = !parecido && ALCANCES.includes(n) && sobran.find((s) => ALCANCES.includes(s));
    if (parecido) {
      problemas.push({ tipo: "cambia", texto: `Revisa la ortografía de \`${parecido}\`. ¿Quisiste escribir \`${n}\`?` });
      sobran = sobran.filter((s) => s !== parecido);
    } else if (alcance) {
      problemas.push({ tipo: "cambia", texto: `El alcance no es correcto: escribiste \`${alcance}\`, pero este recurso necesita \`${n}\`.` });
      sobran = sobran.filter((s) => s !== alcance);
    } else if (n === "--allow" && (fd.has("--action") || fd.has("--rules"))) {
      const tiene = fd.has("--action") ? "--action" : "--rules";
      problemas.push({ tipo: "falta", texto: `\`--action\` y \`--rules\` van juntos, y solo escribiste \`${tiene}\`. También puedes usar \`--allow\`.` });
      sobran = sobran.filter((s) => s !== "--action" && s !== "--rules");
    } else problemas.push({ tipo: "falta", texto: `Falta \`${n}\`${explica(n)}.` });
  }
  for (const n of sobran) problemas.push({ tipo: "sobra", texto: `Sobra \`${n}\`: no hace falta en este comando.` });

  for (const [n, f] of fe) {
    if (!fd.has(n) || faltan.includes(n)) continue;
    const g = fd.get(n);
    if (f.valor !== null && (g.valor === null || g.valor === "")) {
      problemas.push({ tipo: "falta", texto: `A \`${n}\` le falta su valor.` });
    } else if (f.valor === null && g.valor !== null) {
      problemas.push({ tipo: "sobra", texto: `\`${n}\` no lleva valor.` });
    } else if (normalizarValor(n, f.valor) !== normalizarValor(n, g.valor)) {
      problemas.push({ tipo: "cambia", texto: `El valor de \`${n}\` no es el que pide el ejercicio: escribiste \`${g.valor}\`.` });
    }
  }
  return { ok: problemas.length === 0, problemas, avisos: dado.avisos };
}

/** Compara lo escrito con la solución y sus alternativas. Devuelve la comparación más cercana. */
export function compararComando(entrada, solucion, opciones = {}) {
  if (!entrada.trim()) return { ok: false, avisos: [], problemas: [{ tipo: "falta", texto: "Escribe el comando antes de comprobar." }] };
  return [solucion, ...(opciones.alternativas ?? [])]
    .map((s) => compararUna(entrada, s, opciones))
    .reduce((a, b) => (b.problemas.length < a.problemas.length ? b : a));
}

/** `orden` es la lista de ids propuesta. `dependencias` son pares [antes, después]. */
export function compararOrden(orden, dependencias) {
  return dependencias.filter(([a, b]) => orden.indexOf(a) > orden.indexOf(b));
}

export function compararHueco(dado, aceptadas) {
  const limpio = (s) => s.trim().replace(/^[—–]+(?=[a-z])/, "--").replace(/\s+/g, " ");
  return aceptadas.some((a) => limpio(a) === limpio(dado));
}
