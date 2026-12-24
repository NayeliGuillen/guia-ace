# Ruta ACE

Guía de estudio en español para la certificación Google Cloud Associate Cloud Engineer. Usa HTML, CSS y JavaScript, sin frameworks ni compilación.

## Cómo estudiar

1. **Lección:** cada parte indica si es “Clave para el examen” o “Para entender mejor”.
2. **Entender a detalle:** escribe comandos, completa, ordena y encuentra fallas, con pistas.
3. **Modo examen:** casos con explicación de cada opción, un minisimulacro por módulo (15 preguntas en 30 minutos) y un **simulacro completo** (50 preguntas en 2 horas, repartidas según el peso oficial de cada sección).
4. **Repaso:** primero tus errores y después lo que toca refrescar. Lo resuelto vuelve a los 1, 3, 7, 14 y 30 días.

**Plan diario:** elige la fecha de tu examen y la página reparte las lecciones que faltan. Se recalcula cada día y deja los últimos días para simulacros y repaso.

“Lo entiendo” mide lecciones y ejercicios. “Listo para el examen” mide las preguntas tipo examen que recuerdas en días distintos. No predice el resultado del examen.

## Instalarla en el celular

- **Android:** abre la página en Chrome o Brave y elige **Instalar aplicación** o **Agregar a pantalla de inicio** en el menú.
- **iPhone:** ábrela en Safari, toca **Compartir** y luego **Agregar a pantalla de inicio**.

Después de abrirla una vez con internet, también funciona sin conexión.

## Abrirla en tu computadora

Los archivos JSON no cargan si abres `index.html` con doble clic. En la carpeta del proyecto, ejecuta:

```
python -m http.server 8000
```

Entra a <http://localhost:8000>. Para detener el servidor, presiona `Ctrl + C`.

## Publicarla

### 1. Subir el código a GitHub

1. Entra a <https://github.com/new>. Escribe un nombre, por ejemplo `guia-ace`, elige **Public** y no agregues README, `.gitignore` ni licencia.
2. En la carpeta del proyecto, ejecuta los comandos siguientes. Cambia `USUARIO` por tu usuario de GitHub y `TU_CORREO_NOREPLY` por el correo privado que aparece en GitHub, en **Settings > Emails**. Así tu correo personal no queda público.

```
git init -b main
git config user.name "USUARIO"
git config user.email "TU_CORREO_NOREPLY"
git add .
git status
git commit -m "Primera versión"
git remote add origin https://github.com/USUARIO/guia-ace.git
git push -u origin main
```

Revisa la lista de `git status` antes de continuar: no debe haber llaves, contraseñas ni archivos personales.

### 2. Activar GitHub Pages

1. En el repositorio, abre **Settings > Pages**.
2. En **Source**, elige **Deploy from a branch**.
3. Elige la rama `main` y la carpeta `/ (root)`. Presiona **Save**.
4. Espera unos minutos y abre `https://USUARIO.github.io/guia-ace/`.

La página ya funciona y guarda el progreso en cada dispositivo. Lo siguiente sirve para sincronizar.

### 3. Crear el proyecto de Firebase

1. Entra a <https://console.firebase.google.com> y crea un proyecto. No necesitas Google Analytics. Conserva el plan **Spark**, que es gratuito.
2. **Inicio de sesión:** abre **Authentication**, presiona **Comenzar**, elige **Google**, actívalo, selecciona un correo de asistencia y guarda.
3. **Autorizar tu dominio:** en **Authentication > Configuración > Dominios autorizados**, agrega `USUARIO.github.io`, sin `https://` y sin `/guia-ace`. Para probar en tu computadora, confirma que `localhost` esté en la lista y agrégalo si falta.
4. **Base de datos:** abre **Firestore Database** y crea una base de datos. Elige la edición **Standard**, una ubicación cercana (no se puede cambiar después) y el **modo de producción**. No uses el modo de prueba, porque deja los datos abiertos.
5. **Reglas:** en la pestaña **Reglas** de Firestore, reemplaza todo por el contenido de `firestore.rules` y presiona **Publicar**.
6. **Configuración:** en **Configuración del proyecto > Tus apps**, elige el ícono web `</>`, registra la app y no actives Firebase Hosting. Copia el objeto `firebaseConfig`.
7. En `js/firebase-config.js`, reemplaza `null` por ese objeto:

```js
export const firebaseConfig = {
  apiKey: "...",
  authDomain: "...",
  projectId: "...",
  appId: "...",
};
```

8. Sube el cambio:

```
git add js/firebase-config.js
git commit -m "Conecta Firebase"
git push
```

9. Espera unos minutos, abre tu página, presiona **Entrar** arriba a la derecha e inicia sesión con Google. Repite en otro dispositivo para confirmar que aparece tu avance.

### ¿Es seguro publicar la `apiKey`?

Sí. La configuración web de Firebase identifica el proyecto, pero no da acceso a los datos. Los protegen el inicio de sesión y `firestore.rules`. GitHub puede enviarte una alerta por esa llave.

Lo que **nunca** debes subir es una cuenta de servicio (un JSON con `private_key`), contraseñas o datos de laboratorios.

## Si algo falla

| Mensaje | Solución |
|---|---|
| “Este dominio no está autorizado” | Agrega `USUARIO.github.io` en los dominios autorizados |
| “Falta activar el proveedor Google” | Actívalo en Authentication |
| “Firestore rechazó el acceso” | Publica las reglas de `firestore.rules` |
| No aparece el botón para iniciar sesión | `js/firebase-config.js` todavía dice `null`, o falta esperar la publicación |

## Agregar temas

1. Crea una carpeta, por ejemplo `contenido/modulo-16/`, con `lecciones.json`, `ejercicios.json` y `examen.json`. Usa los del módulo 1 como modelo.
2. En `contenido/indice.json`, agrega el módulo con su sección y `disponible: true`.
3. Si un ejercicio usa un flag nuevo, descríbelo en `contenido/flags.json`.
4. No cambies los `id` ya publicados, porque el progreso se guarda con ellos. No los repitas entre módulos.

**Bloques de lección:** `texto`, `lista`, `analogia`, `aviso`, `tabla`, `ruta`, `salida` y `comando`.

**Enfoque:** en cada bloque, `enfoque` vale `examen` o `detalle`.

**Preguntas tipo examen:** van en `examen.json`. Llevan 4 opciones, o 5 si hay varias correctas, y cada opción explica su `porque`. `clave` enseña a reconocer la respuesta. Las pruebas avisan si la opción correcta suele ser la más larga, porque se podría adivinar.

**Ejercicios:** `comando`, `fichas`, `huecos`, `ordenar`, `diagnostico` y `opcion`. En `ordenar`, escribe los pasos en un orden correcto y usa `dependencias` para indicar qué va antes de qué. En `comando`, `alternativas` y `opcionales` aceptan otras formas válidas.

La sección **Práctica** se edita en `contenido/rapida/`: fichas, tarjetas, árboles de decisión, autoevaluación, glosario y cursos.

## Pruebas

Necesitan Node.js 22 y no instalan nada:

```
npm test
```

Revisan el validador, el progreso, que el contenido esté completo y que no haya secretos.

## Créditos

Parte de la práctica rápida se basa en un proyecto con licencia MIT. Consulta `CREDITOS.md` y consérvalo al publicar.
