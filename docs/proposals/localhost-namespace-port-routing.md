# Propuesta (rev. 8): cada superficie = namespace + site opcional, un solo `<Cleaker>`

Estado (rev. 7, 2026-12-14): **las decisiones de Sui (t255u) están en netget `main` (commit 16ef4d9)**: manifest A con
respaldo estático, `/netget` como puntero al panel de la máquina, y la PWA activada en `frontend_local`. Con el sí de Sui
(t265u) se empezó a activar el gateway local real solo para las puertas `*.localhost` y la IP; ver §10 para el estado de
hoy. El modelo de navegación (§9) sigue siendo dirección de diseño. La rev. 7 agrega §10, «Puertas»; la rev. 8 agrega §11, «Search».

Cambios de la rev. 5 frente a la rev. 4: `localhost/netget` se queda, como **puntero**; la PWA vive en la GUI y cada site la activa;
nginx **sí** cambia si el manifest se genera en el servidor; se agrega la sección del agente.

## 1. El modelo

- **Toda superficie es un namespace más, opcionalmente, un site**, y la dibuja el único `<Cleaker>` de la GUI.
  - **Caso 1, sin site:** la puerta del namespace, la landing pelada de QR.me (`localhost` en la raíz).
  - **Caso 2, con site:** un site montado sobre el namespace, con su marca. La app de netget es **namespace + site con
    GUI**; en la máquina se ve la marca Netget sobre el namespace de la máquina.
- **`localhost` aquí es lo que `cleaker.me` es en su VM:** la misma superficie con su propio namespace.
- El **host** nombra; el **puerto** es transporte (NRP v0.3.0 regla 1; borrador v0.4 §3a). Sin `/_ports/` ni `?port=`.
  `:PORT` sin namespace sigue siendo error. Si namespace y puerto no coinciden, manda el namespace; si el puerto no
  responde, falla ahí (R6). En NRP solo conviene cerrar la errata E1.
- **La máquina** es donde se agregan los namespaces: en la Mac, `127.0.0.1`, con el namespace `localhost`; en la VM,
  `netget.site`, con el namespace `cleaker.me`. `netget.site` es `netget.main.server.name` (monad
  `claim/mainServer.ts`).

## 2. El panel y el puntero `/netget`

**Sui (t253u):** `localhost/netget` se queda; es un puntero.

**Lectura propuesta (pregunta para Sui):** el panel vive en el nombre de la máquina (`127.0.0.1` en la Mac,
`netget.site` en la VM), y desde el namespace se llega por el puntero `/netget`, que lleva al origen de la máquina. Así
el código de administración nunca comparte origen, ni almacenamiento, con la superficie donde se inicia sesión, y el
service worker de la PWA (scope `/`) no tiene que esquivar `/netget`.

**Qué hace hoy:**
- `offerGatewayDocument.js`: `GATEWAY_BRANCH_ROUTES` (l.15–25) lista `/netget`, `/home`, `/domains`, `/logs`,
  `/monad`, `/machine`, `/apps`, `/terms-and-conditions`, `/privacy-policy`. `atGatewayPointer` (l.32–36) es verdadero
  en root mode y en la puerta del servidor principal, o en esas rutas. `offerGatewayDocument` ofrece `NETGET_DOCUMENT`
  si es el puntero y pasa el chequeo de admin; en root mode, sin ese chequeo (l.49). O sea: hoy `localhost/netget`
  **dibuja el panel en el mismo origen** para un admin.
- `docs/MachineAndNamespace.md` l.71: «`localhost` is unchanged: a namespace door, the panel only at `/netget` for an
  admin.»
- `tests/entry-composition.test.ts` l.153–155: «a handle at /netget is the pointer».

**Qué cambiaría con «puntero»:**
- En el origen del namespace (`localhost`, y en la VM `cleaker.me` y sus handles), `/netget` y las rutas de la rama
  dejarían de dibujar el panel: mostrarían un enlace, o redirigirían, a `http://127.0.0.1/netget` (Mac) o
  `https://netget.site/` (VM). `offerGatewayDocument` no ofrecería `NETGET_DOCUMENT` fuera del origen de la máquina.
- `GATEWAY_BRANCH_ROUTES` seguiría sirviendo para reconocer el puntero, pero ya no para ofrecer el panel ahí.
- `MachineAndNamespace.md` l.71 pasaría a decir que `/netget` en `localhost` es un puntero al panel de la máquina.
- El test de composición cambiaría con ellos.
- Una redirección entre orígenes es una navegación nueva: la sesión de admin se abre en el origen de la máquina.

## 3. La PWA

- **En la GUI, y cada site decide si la activa.** El kit ya está en this.gui (`scripts/pwa/`, plugin de Vite) y su
  comentario dice «Any site opts in the same way» (`cleaker-me-app/vite.config.ts`). El front de netget lo activa igual
  que `cleaker-me-app`.
- **Requisito previo:** `Typescript/scripts/pwa/`, `Typescript/public/pwa/` y `Typescript/tests/pwaKit.test.ts` siguen
  **sin seguimiento** en git en `packages/GUI` (verificado). Hay que commitearlos primero, con el sí de Sui, o el front
  de netget dependería de archivos que no están en ningún repo.
- El manifest toma el nombre del namespace que declara el monad de la raíz, no del texto del host.

## 4. nginx: ¿llega al backend un manifest generado en el servidor?

**No, sin un `location` nuevo.** En el bloque `localhost 127.0.0.1`:

| Ruta | Qué la atiende | Resultado hoy en el nginx real |
|---|---|---|
| `/manifest.webmanifest` | `location /`: `try_files $uri $uri/ /index.html` (generador `setNginxConfigRoutes.ts` l.618–630; instalado `conf.d/netget_app.conf` l.400–406) | **200 `text/html`**: devuelve `index.html` (`<title>netget</title>`), no llega al backend. |
| `/sw.js` | regex `location ~* ^(?!/apps/).+\.(css|js|…)$` con `root` en el dist (generador l.661–668; instalado l.486–493) | **404**: el archivo no está en el dist. |
| `/pwa/icon-192.png`, `/pwa/icon.svg` | la misma regex | **404**. |

En modo dev del front, `location /` hace `proxy_pass` al servidor de Vite (l.599–609), que sí podría generarlo; el
nginx real sirve el dist.

**Alternativas:**

| Opción | nginx | Nombre del namespace | Nota |
|---|---|---|---|
| A. `location = /manifest.webmanifest` nuevo hacia el backend o Lua | **Cambia** | Sí, generado con el namespace declarado | Un cambio chico y explícito. `sw.js` y `/pwa/*` pueden salir estáticos del build: basta con que el build los ponga en el dist. |
| B. Manifest estático con nombre genérico | No cambia | No | Contradice que el nombre salga del namespace declarado. |
| C. Un manifest estático por despliegue (Mac: `localhost`; VM: `cleaker.me`) | No cambia | Sí, fijo por máquina | Hay que generarlo en cada build o despliegue; si la máquina cambia de namespace, hay que rehacerlo. |

**Recomendación:** A, si el nombre debe salir siempre del namespace declarado. C sirve si se acepta un nombre fijo por
máquina. En cualquier caso, la frase «nginx no se toca» de la rev. 4 no se sostiene para A.

## 5. El agente

La decisión del 12 de noviembre fue «cleaker.me = el namespace viéndose a sí mismo + agente». El agente (desbloquear,
firmar, aprobar por origen) **no es parte de la superficie común**. Queda aparte y **fuera del bundle del panel**, aunque
todavía no se construya. `Identity-Custody-Contract.md` pide un origen propio y una ventana visible (l.21).
`cleaker-me-app` no trae código de agente. El front de netget sí deriva la seed de usuario + secreto en la página
(`session/resolveNetgetSeed.js`); eso se revisa con el contrato de custodia cuando exista el agente.

## 6. Inventario (de la rev. 4, resumido)

| Pieza | cleaker-me-app | Front de netget | Qué hacer |
|---|---|---|---|
| Shell | `<Cleaker>` | Un solo `<Cleaker>` con `site`, documento y páginas | Ya compartido. |
| Namespace | loopback → `localhost`; si no, `cleaker.me` (`main.tsx` l.15–16) | Boot del monad, `/main-server-namespace` o el host como borrador | El front ya lo hace mejor. |
| Kit PWA | Activado | No activado | El front de netget lo activa (§3). |
| Favicon según el tema | `followThemeFavicon()` | No | Activarlo junto con la PWA. |
| `sites.ts` | Lista vacía de enlaces | No | Nada que mover. |
| Proxy al monad | `serve.mjs` | nginx | Redundante detrás de netget. |
| Pruebas | `verify.mjs`, `pwa-check.mjs` | `tests/entry-composition.test.ts` | Reusar contra `http://localhost`. |

## 7. Plan

1. Commitear el kit PWA de la GUI (con el sí de Sui).
2. Activar la PWA en el front de netget; decidir cómo se sirve el manifest (§4).
3. **Probar en un rig desechable**, con el build del front en un `--outDir` aparte, porque
   `frontend_local/vite.config.js` escribe en `assets/main-server-ui/dist`, la carpeta que sirve el nginx real.
   `http://localhost:P/` instalable; `/netget` como puntero; `http://127.0.0.1:P/` la máquina con el panel.
4. **Actualizar el front que sirve el nginx real** (el dist instalado es del 24 de noviembre y no trae el root mode del
   13 de diciembre): paso aparte, con su propio sí.
5. Decidir dónde vive el agente antes de mover llaves a la máquina.

La PWA se instalará desde `http://localhost`, otro origen que `127.0.0.1:8775`: habrá que instalarla de nuevo. Borrar
`cleaker.me.app` requiere el sí explícito de Sui.

## 8. Preguntas

Respondidas (Sui, t255u):
- **Manifest: A**, con respaldo estático. El `location = /manifest.webmanifest` sale del generador
  (`setNginxConfigRoutes.ts`), con test; el backend lo arma con el namespace del Host; si el backend no responde, nginx
  sirve `/pwa/manifest.fallback.webmanifest` del dist (nombre genérico «namespace»).
- **Puntero:** `localhost/netget` se queda, pero **lleva al panel de la máquina** (`http://127.0.0.1/netget` en la Mac,
  `https://netget.site/` en la VM, derivado de `/main-server-namespace`). El panel no se dibuja en el origen del
  namespace, y sus páginas son chunks aparte que solo se cargan en el origen de la máquina.

Abiertas:
1. ¿Página con enlace (lo construido) o redirección automática?
2. ¿El nombre del manifest de respaldo se queda «namespace»?
4. ¿El agente vive en el monad local (`127.0.0.1`) o en una página mínima propia? ¿En qué origen?
5. En `127.0.0.1`, ¿la máquina con el panel también es instalable?
6. ¿Se cierra la errata E1 en el borrador v0.4?

## 9. Modelo de navegación: árboles, no páginas

**Sui (t261u):** la web no se recorre página tras página, sino como árboles. Desde donde se empiece se entra a un árbol, y
de ahí se va.

- **Toda dirección es una entrada a un árbol.** `localhost`, `localhost/netget`, `127.0.0.1`, `127.0.0.1/netget`,
  `cleaker.me`, `netget.site`… El **host** es el namespace, es decir la raíz; la **ruta** es la posición dentro del árbol.
  Es lo que ya expresan `GUI.Address` y `positionExpression` en this.gui, sobre la única superficie `<Cleaker>`.
- **Dentro de un origen (esquema + host + puerto) la navegación es fluida.** La GUI despliega y pliega ramas, baja a los
  hijos o sube al padre sin recargar (en el cliente, con la History API). La URL refleja la posición actual, y un enlace
  profundo vuelve a entrar en ese nodo. El app shell del service worker hace que volver a entrar sea inmediato.
- **Cruzar de origen es saltar a otro árbol.** `localhost` → `127.0.0.1`, o `cleaker.me` → `netget.site`: el navegador
  hace una navegación real, y no comparte almacenamiento, sesión ni service worker.
- **El puntero `/netget` es una rama cuyo hijo es el árbol de otra máquina.** Así funciona la página con enlace que ya
  está construida.
- **Hoy el salto pide volver a iniciar sesión.** Después, el agente de llaves (aparte, según
  `Identity-Custody-Contract.md`) cruza la sesión, y el salto se siente como abrir otra rama.

**Estado:** dirección de diseño, no implementada. Lo construido en la rev. 6 (manifest A con respaldo, puntero al panel
de la máquina, PWA en `frontend_local`; las piezas de netget están en el commit 16ef4d9 y el kit PWA de la GUI en
64c9f756) es compatible con ella. Para implementarla haría falta, a grandes
rasgos:
1. Un ruteo que haga corresponder ruta ↔ posición en el árbol, en los dos sentidos, dentro del origen.
2. Cargar las ramas bajo demanda (lazy), como ya se hace con las páginas del panel.
3. Ninguna recarga completa dentro del mismo origen: solo los saltos entre orígenes navegan de verdad.

## 10. Puertas

**Sui (t264u, t265u):** todo lo que se escriba en la barra se va volviendo namespace, y se resuelve desde el localhost y
desde las IPs de la máquina. Se empieza por lo que sale gratis: `*.localhost` y la IP.

- **Toda dirección es una puerta al árbol de la máquina.** La máquina tiene un solo árbol; cada dirección entra por un
  punto distinto (§9).
- **Un nombre entra por su namespace.** `localhost`, `sui.localhost` y `fulltrailer.localhost` entran cada uno por su
  propio namespace. El manifest de esa puerta lleva ese nombre, y `/netget` en ella es el puntero al panel.
- **Una IP no tiene nombre: entra por la raíz de la máquina**, y de ahí se baja (§9). `127.0.0.1` dibuja el panel, y su
  manifest lleva el nombre de la máquina (`mainServerName`, o «netget» si no hay ninguno declarado).
- **`*.localhost` sale gratis.** El navegador lo resuelve a loopback sin DNS ni `/etc/hosts`, y lo trata como contexto
  seguro (service worker y PWA sin https). Por eso es la primera puerta que se activa.
- **`.local` queda diferido.** Hace falta:
  - anunciar por mDNS cada nombre;
  - https en los otros dispositivos, con la CA de mkcert instalada y aceptada en cada uno;
  - que el panel solo aparezca en una puerta visible en la red cuando haya identidad.

  `local.netget` se quitó el 7 de octubre, así que reabrirlo es una decisión nueva, no una vuelta atrás.
- **Namespaces desechables para agentes: un rig de dev-env**, no el gateway real. Por ejemplo:
  `DEV_ENV_ROOT=rig.localhost DEV_ENV_PORT=7410 dev-env/dev-env start`.
  - Los nombres tienen que terminar en `.localhost`.
  - Los nombres de tres niveles, como `fulltrailer.whatever.localhost`, hoy se resuelven como desconocidos
    (por verificar después del reload).
  - Un nombre reclamado en el gateway real no es desechable.

**Estado de la activación (2026-12-14, ~20:25–20:45 hora de CDMX):**
- **Hecho:**
  - Respaldo en `~/gro50-activation-backup-20261214-202450/`, con `ROLLBACK.md` y `verify.sh`.
  - Fuente: el checkout del repo en `main` 16ef4d9, con monad.ai@3.0.1, que trae el arreglo de named spaces.
    `~/.get/current`, que apuntaba a una release borrada, ahora apunta a `r20261211-3`, porque el registro del monad
    netget usa `~/.get/current/modules/monad/Typescript` como cwd.
  - Front real compilado: `sw.js`, `pwa/*` y `pwa/manifest.fallback.webmanifest`.
  - `nginx.conf`, `netget_app.conf` y los Lua regenerados con el generador de netget, con el bloque `*.localhost`, el
    manifest con respaldo y `/sw.js`. `openresty -t` pasa.
  - Backend arriba en :3000 y monad en :8161. El backend ya entrega el manifest correcto: localhost=«localhost» y
    127.0.0.1=«netget».
- **Pendiente:** el **reload** de OpenResty. El master corre como root y `sudo` pide contraseña, así que Sui tiene que
  correr `sudo /opt/homebrew/bin/openresty -c /opt/homebrew/etc/openresty/nginx.conf -s reload` y luego el `verify.sh` del
  respaldo. Hasta entonces, :80 sigue con la configuración vieja en memoria: `/manifest.webmanifest` devuelve
  `index.html` y todos los `*.localhost` caen en el SPA.

## 11. Search

El search (⌘K) puede encontrar **usuarios como namespaces** (`suign.localhost`, `jabellae.cleaker.me`), y los resuelve
igual que a las apps o los dominios.

- **El alcance es el árbol del lado IZQUIERDO de `@`**: el namespace donde estás. La puerta de la derecha solo dice por
  dónde entraste.
  - `localhost` → los usuarios de tu localhost.
  - `cleaker.me` → los usuarios de cleaker.me.
  - `cleaker.me @ localhost` → los usuarios de cleaker.me, aunque estés parado en tu máquina.
- **Nunca se adivina el árbol por la ubicación.** El search siempre sabe en qué árbol busca.
- **Solo muestra la superficie pública** de cada usuario, nunca algo que requiera abrir un secreto.

**Estado:** decidido como dirección (Sui, t281u), no implementado.
