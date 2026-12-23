import test from "node:test";
import assert from "node:assert/strict";
import { compararComando, compararOrden, compararHueco } from "../js/validador.js";

const S = "gcloud compute addresses create ip-red --region=us-central1";
const F = "gcloud compute firewall-rules create permitir-web --allow=tcp:80 --source-ranges=130.211.0.0/22,35.191.0.0/16 --target-tags=web-lb";
const ok = (e, s = S, o) => { const r = compararComando(e, s, o); assert.ok(r.ok, JSON.stringify(r.problemas)); return r; };
const mal = (e, patron, s = S, o) => { const r = compararComando(e, s, o); assert.equal(r.ok, false); assert.match(r.problemas.map((p) => p.texto).join("\n"), patron); return r; };

test("acepta --flag=valor, --flag valor, otro orden y espacios extra", () => {
  ok(S);
  ok("gcloud compute addresses create ip-red --region us-central1");
  ok("  gcloud   compute addresses  create --region=us-central1   ip-red  ");
  ok("$ gcloud compute addresses create ip-red --region='us-central1'");
  ok("gcloud compute firewall-rules create permitir-web --target-tags web-lb --source-ranges 35.191.0.0/16,130.211.0.0/22 --allow tcp:80", F);
});
test("acepta saltos de línea con \\ en Linux y Windows", () => {
  ok("gcloud compute addresses create ip-red \\\n  --region=us-central1");
  ok("gcloud compute addresses create ip-red \\\r\n  --region \\\r\n us-central1");
  assert.equal(ok("gcloud compute addresses create ip-red \\  \n --region=us-central1").avisos.length, 1);
  assert.equal(ok(S + " \\").avisos.length, 1);
});
test("avisa cuando falta \\ entre líneas", () => { mal("gcloud compute addresses create ip-red\n--region=us-central1", /Falta `\\` al final de la línea 1/); });
test("dice qué falta y qué sobra", () => {
  mal("gcloud compute addresses create ip-red", /Falta `--region`/);
  mal("gcloud compute addresses create --region=us-central1", /Falta `ip-red`/);
  mal(S + " --network-tier=PREMIUM", /Sobra `--network-tier`/);
  mal("gcloud beta compute addresses create ip-red --region=us-central1", /Sobra `beta`/);
  mal("gcloud compute addresses create ip-red --region", /`--region` le falta su valor/);
  mal("   ", /Escribe el comando/);
});
test("reconoce errores de tecleo y alcance equivocado", () => {
  mal("gcloud compute adresses create ip-red --region=us-central1", /ortografía de `adresses`/);
  mal("gcloud compute addresses create ip-red --regoin=us-central1", /ortografía de `--regoin`/);
  mal("gcloud compute addresses create ip-red --global", /escribiste `--global`.*necesita `--region`/);
  mal("gcloud compute addresses create ip-red -region=us-central1", /dos guiones/);
  mal("gcloud compute addresses create ip-red --region=us-east1", /valor de `--region`/);
});
test("detecta comillas abiertas, flags repetidos y espacios tras la coma", () => {
  mal('gcloud compute addresses create "ip-red --region=us-central1', /comilla/);
  mal(S + " --region=us-central1", /más de una vez/);
  const p = "gcloud compute target-pools add-instances pool-web --instances=web-1,web-2 --region=us-central1";
  mal(p.replace("web-1,web-2", "web-1, web-2"), /./, p);
  ok(p.replace("web-1,web-2", '"web-1, web-2"'), p);
});
test("trata como iguales las formas equivalentes de firewall", () => {
  ok(F.replace("--allow=tcp:80", "--action=ALLOW --rules=tcp:80") + " --direction=INGRESS --network=default", F);
  mal(F.replace("--allow=tcp:80", "--rules=tcp:80"), /van juntos/, F);
  mal(F + " --direction=EGRESS", /valor de `--direction`/, F);
  mal(F.replace(/ --source-ranges=\S+/, ""), /Falta `--source-ranges`/, F);
  const abierta = "gcloud compute firewall-rules create x --allow=tcp:80 --source-ranges=0.0.0.0/0";
  ok("gcloud compute firewall-rules create x --allow=tcp:80", abierta);
});
test("flags sin valor, opcionales y alternativas", () => {
  const g = "gcloud compute addresses create ip-web --ip-version=IPV4 --global";
  ok("gcloud compute addresses create --global ip-web --ip-version ipv4", g);
  mal(g.replace("--global", "--global=true"), /no lleva valor/, g);
  ok(g + " --network-tier=PREMIUM", g, { opcionales: { "--network-tier": ["PREMIUM"] } });
  mal(g + " --network-tier=STANDARD", /Sobra/, g, { opcionales: { "--network-tier": ["PREMIUM"] } });
  ok("gcloud compute addresses create ip-web --global", g, { alternativas: ["gcloud compute addresses create ip-web --global"] });
  const b = "gcloud compute backend-services create s --load-balancing-scheme=EXTERNAL_MANAGED --global";
  mal("gcloud compute backend-services create s --global", /Falta `--load-balancing-scheme`/, b);
});
test("corrige lo que cambian los teclados de celular", () => {
  assert.equal(ok("gcloud compute addresses create ip-red —region=us-central1").avisos.length, 1);
  assert.equal(ok("gcloud compute addresses create “ip-red” --region=us-central1").avisos.length, 1);
});
test("ordenar y huecos", () => {
  assert.deepEqual(compararOrden(["b", "a", "c"], [["a", "b"], ["b", "c"]]), [["a", "b"]]);
  assert.deepEqual(compararOrden(["b", "a", "c"], [["a", "c"], ["b", "c"]]), []);
  assert.ok(compararHueco("  --zone ", ["--zone"]));
  assert.ok(!compararHueco("--region", ["--zone"]));
});
