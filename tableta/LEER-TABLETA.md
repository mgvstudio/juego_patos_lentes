# Encuentra los Patos — versión Tableta

Carpeta **independiente** con todo lo necesario para correr el juego 2D
(táctil / pantalla completa) en una tableta. No usa nada de la carpeta padre.

## Cómo abrirlo

- En tu PC con XAMPP: `http://localhost/juego_patos_lentes/tableta/`
- Desde la tableta en la misma red: `http://192.168.X.X/juego_patos_lentes/tableta/`
- En el hosting: sube esta carpeta tal cual; `config.php` detecta solo el entorno.

## Qué contiene

- `index.php` — el juego (igual que la versión original, sin el enlace a VR).
- `api.php`, `db.php`, `config.php`, `instalar.sql` — ranking en MySQL.
- `background6.jpg`, `pato.png` — escenario y pato.
- `assets/` — CSS de marca, fuentes, logos y `js/game.js`.

## Base de datos

Usa la **misma** base y la misma tabla `puntajes` que la versión original,
así que el ranking se comparte entre tableta y lentes. Si la quieres separada,
cambia `dbname` en `config.php`.

## Lo que trae de la versión de lentes (VR)

- **Cuack real** al atrapar cada pato (`duck quack.mp3`); si el archivo no
  carga, suena un cuack sintetizado de respaldo.
- **Cuenta regresiva de 1:30**: el HUD dice *Restante*, el reloj se pone
  ámbar bajo 20 s y rojo (latiendo) bajo 10 s.
- **Revelado al acabarse el tiempo**: la escena se tiñe de verde y los patos
  que faltaban aparecen sin camuflaje durante 4 segundos.
- Las partidas **incompletas no van al ranking** (igual que en los lentes),
  para que los tiempos sean comparables.
- **Nombre en la portada**, recordado en la tableta: al ganar, el tiempo se
  guarda solo, sin volver a preguntar.
- Vibración del dispositivo al atrapar un pato.
- Sonido de victoria y aviso grave cuando se acaba el tiempo.

Todo esto se ajusta en `CONFIG`, arriba de `assets/js/game.js`:
`tiempoLimite` (0 = sin límite), `segundosRevelado`, `avisoAmbar`,
`avisoRojo`, `sonidoPato`, `volumenPato`, `vibracion`.

## Cambiar el fondo o el número de patos

En `assets/js/game.js`, arriba del todo (`CONFIG`):
`imagenFondo` y las coordenadas de los patos. Si usas otro fondo
(`background1..5.jpg`), cópialo también a esta carpeta.
