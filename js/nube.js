// Inicio de sesión con Google y sincronización con Firestore. Es opcional.
import { firebaseConfig } from "./firebase-config.js";
import { sanear } from "./progreso.js";

const SDK = "https://www.gstatic.com/firebasejs/13.5.1";
const ESPERA = 4000; // agrupa varios cambios en una sola escritura

const ERRORES = {
  "auth/unauthorized-domain": "Este dominio no está autorizado en Firebase. Agrégalo en Authentication, Configuración, Dominios autorizados.",
  "auth/popup-blocked": "El navegador bloqueó la ventana de Google. Permite las ventanas emergentes e intenta de nuevo.",
  "auth/operation-not-allowed": "Falta activar el proveedor Google en Firebase Authentication.",
  "auth/network-request-failed": "No hay conexión con Google. Intenta de nuevo cuando tengas internet.",
  "permission-denied": "Firestore rechazó el acceso. Revisa que publicaste las reglas de firestore.rules.",
};
const mensaje = (e) => ERRORES[e.code] ?? `No se pudo sincronizar (${e.code ?? e.message}). Tu avance sigue guardado en este dispositivo.`;

export class Nube {
  constructor(progreso, alCambiar) {
    this.progreso = progreso;
    this.alCambiar = alCambiar;
    this.usuario = null;
    this.estado = firebaseConfig ? "cargando" : "sin-configurar";
    this.error = "";
    this.temporizador = null;
    this.enCurso = null;
    this.sucio = false;
  }
  #poner(estado, error = "") { this.estado = estado; this.error = error; this.alCambiar(); }

  async iniciar() {
    if (!firebaseConfig) return;
    this.progreso.alCambiar(({ local }) => { if (local) this.programar(); });
    addEventListener("online", () => (this.auth ? this.sincronizar() : this.#conectar()));
    addEventListener("visibilitychange", () => { if (this.auth) this.sincronizar(); });
    await this.#conectar();
  }
  async #conectar() {
    if (this.auth || this.conectando) return;
    this.conectando = true;
    try {
      const [app, auth, fs] = await Promise.all(["app", "auth", "firestore"].map((m) => import(`${SDK}/firebase-${m}.js`)));
      this.A = auth; this.F = fs;
      const instancia = app.initializeApp(firebaseConfig);
      this.db = fs.getFirestore(instancia);
      this.auth = auth.getAuth(instancia);
      this.auth.languageCode = "es";
      auth.onAuthStateChanged(this.auth, (u) => {
        this.usuario = u;
        if (u) { this.progreso.entrar(u.uid); this.sincronizar(); }
        else { if (this.progreso.cuenta) this.progreso.salir(); this.#poner("sin-sesion", this.error); }
      });
    } catch {
      this.#poner("sin-conexion");
    } finally { this.conectando = false; }
  }
  async entrar() {
    try { await this.A.signInWithPopup(this.auth, new this.A.GoogleAuthProvider()); }
    catch (e) {
      if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") this.#poner("sin-sesion", mensaje(e));
    }
  }
  async salir() {
    await this.sincronizar();
    clearTimeout(this.temporizador);
    this.error = "";
    await this.A.signOut(this.auth);
  }
  programar() {
    if (!this.usuario) return;
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.sincronizar(), ESPERA);
  }
  /** Lee la nube, la fusiona con lo local y guarda el resultado, todo en una transacción. */
  sincronizar() {
    if (!this.usuario) return Promise.resolve();
    clearTimeout(this.temporizador);
    if (this.enCurso) { this.sucio = true; return this.enCurso; }
    this.enCurso = this.#ciclo().finally(() => { this.enCurso = null; });
    return this.enCurso;
  }
  async #ciclo() {
    const uid = this.usuario.uid;
    this.#poner("sincronizando");
    try {
      do {
        this.sucio = false;
        const ref = this.F.doc(this.db, "usuarios", uid);
        await this.F.runTransaction(this.db, async (tx) => {
          const doc = await tx.get(ref);
          if (this.progreso.cuenta !== uid) return;
          const crudo = doc.exists() ? doc.data().datos : null;
          const remoto = crudo ? sanear(JSON.parse(crudo)) : null;
          if (remoto) this.progreso.mezclar(remoto, false);
          const datos = JSON.stringify(this.progreso.datos);
          if (datos !== crudo) tx.set(ref, { datos, actualizado: this.F.serverTimestamp() });
        });
      } while (this.sucio && this.usuario?.uid === uid);
      if (this.usuario?.uid === uid) this.#poner("sincronizado");
    } catch (e) {
      if (this.usuario?.uid !== uid) return;
      if (!navigator.onLine || e.code === "unavailable") this.#poner("sin-conexion");
      else this.#poner("error", mensaje(e));
    }
  }
}
