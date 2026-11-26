# Encuentra los Patos — versión Meta Quest (manos)

## Qué se agregó

| Archivo | Para qué sirve |
|---|---|
| `vr.php` | La página del juego en VR (portada + escena 3D) |
| `assets/js/vr-game.js` | Todo el motor VR: pantalla curva, patos, manos, paneles |
| `assets/css/vr.css` | Estilos de la portada 2D de `vr.php` |
| `assets/js/vendor/three.min.js` | Three.js r160, guardado en local para no depender de internet |

**La versión de tableta (`index.php`) sigue intacta.** Las dos usan el mismo
`api.php`, la misma base de datos y el mismo ranking. En `index.php` se agregó
solo un enlace a la versión VR.

## Cómo es el juego dentro de los lentes

- El fondo (`mundo3.jpg`) se proyecta en una **pantalla curva gigante de
  190°** que envuelve al jugador. No se ve completa de un vistazo: hay que
  **girar la cabeza** para recorrerla, igual que antes se arrastraba con el dedo.
- Los patos están pegados a esa pantalla, camuflados con la misma mezcla
  *multiply* + opacidad de la versión 2D.
- **Se atrapan apuntando con el índice y haciendo pinza** (índice + pulgar).
  De la mano sale un rayo verde; cuando toca un pato aparece un aro verde.
- Los **mandos de Quest funcionan igual** (gatillo), por si alguien prefiere.
- Al final se guarda el tiempo automáticamente con el nombre que se escribió
  antes de entrar, y se puede ver el ranking dentro del visor.

### Cuenta regresiva

Hay **1:30 minutos** para encontrarlos todos. El marcador muestra el tiempo
*restante*: pasa a ámbar en los últimos 20 segundos y a rojo en los últimos 10.

Si se acaba el tiempo y todavía quedan patos:

1. Suena un aviso grave y **todo el entorno se tiñe de verde**.
2. Los patos que faltaban **aparecen sin camuflaje**, a todo color y por
   encima del tinte, para que el jugador vea dónde estaban.
3. Tras 4 segundos aparece el resumen: *"Se acabó el tiempo — 3 / 5 patos
   encontrados"*.

Las partidas incompletas **no se guardan en el ranking**, para que los tiempos
sigan siendo comparables entre sí.

---

## Requisito importante: HTTPS

WebXR **solo funciona en un contexto seguro**. Es decir:

- `https://loquesea.com/vr.php` ✅
- `http://localhost/vr.php` ✅
- `http://192.168.1.50/vr.php` ❌ (los lentes no verán el botón "Entrar")

### Opción 1 — La más simple: subirlo al hosting (recomendada para el evento)

Sube los archivos al Plesk como siempre y abre en el navegador de los Quest:

```
https://proyectosdevelopmentfactor.com/juego_patos/vr.php
```

Como el dominio ya tiene certificado, funciona sin más.

### Opción 2 — Probar en local con los lentes por cable (modo desarrollador)

Con los Quest conectados por USB y el modo desarrollador activo:

```bash
adb reverse tcp:8080 tcp:80
```

Y dentro de los lentes abre `http://localhost:8080/juego_patos_lentes/vr.php`.
`localhost` cuenta como contexto seguro, así que WebXR se habilita.

### Opción 3 — HTTPS en XAMPP

Activa el módulo SSL de Apache y entra por `https://<ip-de-tu-pc>/...`.
El navegador de los Quest avisará que el certificado no es de confianza:
hay que entrar en *Avanzado → Continuar de todos modos*.

---

## Antes de la demo, en los lentes

1. **Ajustes → Movimiento → Seguimiento de manos: activado**
   (en algunas versiones: *Manos y controles → Usar las manos*).
2. Abre la URL en el navegador de Meta.
3. Escribe el nombre del jugador y pulsa **Entrar con los lentes**.
4. Ya dentro: aparece el panel de bienvenida. Apunta y haz pinza en **Empezar**.

Si la escena queda torcida o el jugador se giró, hay un botón **Centrar** en el
marcador (abajo a la derecha de la vista) que vuelve a poner la escena enfrente.
También hay **Reiniciar** ahí mismo.

---

## Probar en la computadora, sin lentes

Abre `vr.php` en Chrome y pulsa **Probar en pantalla**:

- **Arrastra con el ratón** para mirar alrededor.
- **Clic** sobre los patos para atraparlos.

Sirve para revisar la dificultad y para proyectar la escena en una pantalla
mientras alguien juega con los lentes.

---

## Ajustar el juego

Todo lo editable está en el bloque `CONFIG`, al principio de
`assets/js/vr-game.js`:

```js
totalPatos: 5,            // cuántos patos hay
imagenFondo: 'mundo3.jpg',

radio: 8,                 // a qué distancia queda la pantalla curva (metros)
arcoGrados: 190,          // qué tan envolvente es (180-240 se siente bien)

tiempoLimite: 90000,      // 1:30 en milisegundos. 0 = sin cuenta regresiva
segundosRevelado: 4,      // cuánto dura la revelación en verde al agotarse

tamanoMin: 1.8,           // tamaño del pato en % del ancho de la pantalla
tamanoMax: 2.8,           //   más chico = más difícil
toleranciaApuntado: 1.9,  // qué tan generosa es la puntería (invisible)

camuflaje: { opacidad: 0.62, ... }
```

También se puede ajustar **en vivo desde la consola del navegador** sin tocar
archivos, útil si en el evento la fila avanza lento o muy rápido:

```js
PatosVR.CONFIG.tamanoMin = 2.6;   // patos más grandes = más fácil
PatosVR.CONFIG.tamanoMax = 4.0;
PatosVR.nuevaPartida();

PatosVR.revelar();        // enciende los aros de todos los patos (para probar)
PatosVR.ranking();        // abre el panel de ranking
```

---

## Notas técnicas

- El ranking usa el mismo `api.php` y la misma tabla `puntajes`. No hubo que
  tocar nada del backend.
- Si la base de datos no responde, el juego sigue funcionando y solo avisa
  *"No se pudo guardar el tiempo"* en el panel final.
- `three.min.js` está guardado en `assets/js/vendor/` a propósito: el juego
  arranca aunque el WiFi del evento no tenga salida a internet.
- Las fuentes de marca (MongoDB Value Serif, Euclid Circular A, Source Code Pro)
  se usan también dentro del visor: los paneles 3D se dibujan en canvas con
  esas mismas tipografías.
