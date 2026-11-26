/* =============================================================
   Encuentra los Patos
   -------------------------------------------------------------
   CONFIG concentra todo lo que se puede cambiar sin tocar el
   resto del codigo: cantidad de patos, tamano, imagen y las
   zonas del fondo donde pueden aparecer (todo en % del lienzo,
   asi el juego escala solo en cualquier pantalla o tableta).
   ============================================================= */
const CONFIG = {
  totalPatos: 5,

  // Imagenes: cambia estas rutas para usar otro fondo u otro pato
  imagenFondo: 'background6.jpg',
  imagenPato: 'pato.png',

  // ---- Sonido (igual que la version de lentes) ----
  // Si el mp3 no carga, suena un cuack sintetizado de respaldo.
  sonidoPato:  'duck quack.mp3',
  volumenPato: 0.9,

  // ---- Cuenta regresiva (igual que la version de lentes) ----
  // Tiempo para encontrarlos todos, en milisegundos. 0 = sin limite.
  //   90000 = 1 minuto y medio
  tiempoLimite: 90000,
  // Al agotarse, la pantalla se tine de verde y los patos que falten
  // se muestran sin camuflaje durante estos segundos.
  segundosRevelado: 4,
  // Cuando queda menos de esto, el reloj cambia de color (avisos)
  avisoAmbar: 20000,
  avisoRojo: 10000,

  // Vibracion del dispositivo al atrapar un pato (ms). 0 = sin vibrar.
  vibracion: 40,

  // Tamano del pato como % del ANCHO del lienzo (se sortea entre min y max).
  // Mas pequeno = mas dificil. Como hay zoom con dos dedos, se pueden
  // usar valores bajos sin que sea imposible tocarlos.
  //   Facil   : 3.5 - 5.5
  //   Normal  : 2.4 - 3.6
  //   Dificil : 1.5 - 2.6
  //   Experto : 0.9 - 1.6   <- actual
  //   Extremo : 0.6 - 1.0
  tamanoMin: 0.9,
  tamanoMax: 1.6,

  // Giro aleatorio en grados (+/-)
  giroMax: 22,

  // Separacion minima entre patos, en % del ancho
  separacionMin: 12,

  // Zonas donde pueden esconderse los patos (x, y, ancho, alto en %).
  // Agrega, quita o recorta zonas para dirigir el escondite.
  zonas: [
    { x: 2, y: 4, ancho: 96, alto: 92 }
  ],

  // Se voltean horizontalmente al azar para que no se vean repetidos
  espejoAleatorio: true,

  // ---- Camuflaje ----
  // Que tanto se funden los patos con la ilustracion del fondo.
  //   opacidad : 1 = solido, 0.3 = casi transparente
  //   mezcla   : modo de fusion con el fondo
  //              'multiply'  -> se integra en fondos claros (recomendado)
  //              'luminosity'-> toma el color del fondo
  //              'normal'    -> sin fusion
  //   saturacion / contraste : 1 = sin cambios, menos = mas apagado
  camuflaje: {
    opacidad: 0.5,
    mezcla: 'multiply',
    saturacion: 0.7,
    contraste: 0.85,
    // Cada pato varia un poco para que no se noten todos igual
    variacionOpacidad: 0.12
  },

  // ---- Zoom ----
  // El juego arranca acercado: nunca se ve la imagen completa, hay que
  // recorrerla arrastrando para encontrar a los patos.
  //   zoomInicial : acercamiento con el que empieza cada partida
  //   zoomMin     : lo mas lejos que se puede alejar el jugador
  //                 (igual a zoomInicial = nunca ve la imagen entera;
  //                  ponlo en 1 si quieres permitir ver todo el fondo)
  //   zoomMax     : lo mas cerca que puede acercarse
  zoomInicial: 2.4,
  zoomMin: 2.4,
  zoomMax: 8,

  // Cada partida empieza mirando un punto distinto del fondo
  inicioAleatorio: true,

  // Pixeles invisibles alrededor del pato que tambien responden al toque
  margenToque: 10,
  // Pixeles de arrastre permitidos antes de considerar que fue un movimiento
  // (y no un toque para atrapar un pato)
  umbralToque: 12
};

/* ===== Referencias del DOM ===== */
const $ = (sel) => document.querySelector(sel);

const escenario     = $('#escenario');
const lienzo        = $('#lienzo');
const capaPatos     = $('#capa-patos');
const fondo         = $('#fondo');
const elEncontrados = $('#encontrados');
const elTotal       = $('#total');
const elPistas      = $('#pistas');
const elCrono       = $('#cronometro');
const lienzoConfeti = $('#confeti');
const ctx           = lienzoConfeti.getContext('2d');

/* ===== Estado ===== */
const estado = {
  jugando: false,
  encontrados: 0,
  inicio: 0,
  transcurrido: 0,
  rafCrono: null,
  ultimoTiempo: 0,
  nombre: '',        // se pide en la portada, como en la version de lentes
  gano: false,       // false = se acabo el tiempo
  revelando: false,
  tempRevelado: null // temporizador del revelado, para poder cancelarlo
};

/* =============================================================
   Utilidades
   ============================================================= */
const aleatorio = (min, max) => Math.random() * (max - min) + min;
const limitar   = (v, min, max) => Math.min(max, Math.max(min, v));

function formatearTiempo(ms) {
  const total = Math.max(0, ms);
  const min = Math.floor(total / 60000);
  const seg = Math.floor((total % 60000) / 1000);
  const dec = Math.floor((total % 1000) / 100);
  return String(min).padStart(2, '0') + ':' + String(seg).padStart(2, '0') + '.' + dec;
}

/* Solo para anunciar el limite: "1:30", sin decimas */
function formatearLimite(ms) {
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return m + ':' + String(s).padStart(2, '0');
}

function abrirModal(id)  { $(id).classList.add('activa'); }
function cerrarModal(id) { $(id).classList.remove('activa'); }

/* =============================================================
   Sonido
   -------------------------------------------------------------
   Portado tal cual de la version de lentes: cuack real desde
   'duck quack.mp3' y, si no carga, un cuack sintetizado con
   Web Audio para que el juego nunca se quede mudo.
   ============================================================= */
let _audio = null;

/* Crea el contexto pero no lo despierta: sirve para decodificar
   el mp3 antes de que el jugador toque nada. */
function contextoAudio() {
  if (!_audio) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    _audio = new AC();
  }
  return _audio;
}

/* Contexto listo para sonar (solo despues de un gesto del usuario) */
function audio() {
  const a = contextoAudio();
  if (a && a.state === 'suspended') a.resume();
  return a;
}

let datosCuack = null;      // mp3 sin decodificar
let bufferCuack = null;     // ya decodificado y listo
let decodificando = false;

function precargarCuack() {
  // encodeURI porque el archivo tiene un espacio en el nombre
  fetch(encodeURI(CONFIG.sonidoPato))
    .then((r) => { if (!r.ok) throw new Error('no se encontro'); return r.arrayBuffer(); })
    .then((b) => { datosCuack = b; prepararCuack(); })
    .catch(() => { datosCuack = null; });   // se queda el cuack sintetizado
}

function prepararCuack() {
  if (bufferCuack || decodificando || !datosCuack) return;
  const a = contextoAudio(); if (!a) return;
  decodificando = true;
  a.decodeAudioData(
    datosCuack.slice(0),
    (buf) => { bufferCuack = buf; decodificando = false; },
    ()    => { decodificando = false; }
  );
}

function sonarCuack() {
  const a = audio(); if (!a) return;

  if (!bufferCuack) {          // todavia no esta listo: respaldo sintetizado
    prepararCuack();
    cuackSintetizado();
    return;
  }
  const fuente = a.createBufferSource();
  const vol = a.createGain();
  fuente.buffer = bufferCuack;
  // Pequena variacion de tono para que 5 cuacks seguidos no cansen
  fuente.playbackRate.value = aleatorio(0.94, 1.08);
  vol.gain.value = CONFIG.volumenPato;
  fuente.connect(vol); vol.connect(a.destination);
  fuente.start();
}

function cuackSintetizado() {
  const a = audio(); if (!a) return;
  const t = a.currentTime;
  const osc = a.createOscillator();
  const filtro = a.createBiquadFilter();
  const vol = a.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(680, t);
  osc.frequency.exponentialRampToValueAtTime(190, t + 0.16);
  filtro.type = 'bandpass';
  filtro.frequency.setValueAtTime(1100, t);
  filtro.Q.value = 4;
  vol.gain.setValueAtTime(0.0001, t);
  vol.gain.exponentialRampToValueAtTime(0.35, t + 0.012);
  vol.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  osc.connect(filtro); filtro.connect(vol); vol.connect(a.destination);
  osc.start(t); osc.stop(t + 0.24);
}

/* Aviso de tiempo agotado: dos tonos graves descendentes */
function sonarTiempoFuera() {
  const a = audio(); if (!a) return;
  const t = a.currentTime;
  [[220, 0], [147, 0.28]].forEach(([f, d]) => {
    const osc = a.createOscillator(), vol = a.createGain();
    osc.type = 'square';
    osc.frequency.value = f;
    const t0 = t + d;
    vol.gain.setValueAtTime(0.0001, t0);
    vol.gain.exponentialRampToValueAtTime(0.20, t0 + 0.02);
    vol.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);
    osc.connect(vol); vol.connect(a.destination);
    osc.start(t0); osc.stop(t0 + 0.45);
  });
}

function sonarFinal() {
  const a = audio(); if (!a) return;
  const t = a.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    const osc = a.createOscillator(), vol = a.createGain();
    osc.type = 'triangle';
    osc.frequency.value = f;
    const t0 = t + i * 0.11;
    vol.gain.setValueAtTime(0.0001, t0);
    vol.gain.exponentialRampToValueAtTime(0.22, t0 + 0.02);
    vol.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
    osc.connect(vol); vol.connect(a.destination);
    osc.start(t0); osc.stop(t0 + 0.55);
  });
}

function vibrar() {
  if (!CONFIG.vibracion) return;
  if (navigator.vibrate) { try { navigator.vibrate(CONFIG.vibracion); } catch (e) {} }
}

/* =============================================================
   Zoom y desplazamiento (pellizco con dos dedos + arrastre)
   -------------------------------------------------------------
   La transformacion se aplica al #lienzo completo, asi que el
   fondo y la capa de patos hacen zoom juntos y perfectamente
   alineados.
   ============================================================= */
const vista = { escala: 1, x: 0, y: 0 };
const punteros = new Map();       // pointerId -> {x, y}
let distanciaInicial = 0;
let escalaInicial = 1;
let centroInicial = null;
let huboMovimiento = false;

function aplicarVista() {
  lienzo.style.transform =
    'translate(' + vista.x + 'px,' + vista.y + 'px) scale(' + vista.escala + ')';
  lienzo.classList.toggle('con-zoom', vista.escala > 1.001);
  reportarVista();
}

// Avisa al panel que parte del fondo se esta viendo (fracciones 0..1)
function reportarVista() {
  const lw = lienzo.offsetWidth, lh = lienzo.offsetHeight;
  if (!lw || !lh) return;
  const e = vista.escala;
  const w = Math.min(lw * e, escenario.clientWidth)  / (lw * e);
  const h = Math.min(lh * e, escenario.clientHeight) / (lh * e);
  const x = limitar(-vista.x / (lw * e), 0, 1 - w);
  const y = limitar(-vista.y / (lh * e), 0, 1 - h);
  EnVivo.vista(x, y, w, h);
}

// Convierte coordenadas de pantalla a coordenadas locales del lienzo sin transformar
function aPuntoLocal(clientX, clientY) {
  const rect = escenario.getBoundingClientRect();
  return {
    x: clientX - rect.left - lienzo.offsetLeft,
    y: clientY - rect.top  - lienzo.offsetTop
  };
}

function limitarDesplazamiento() {
  const ancho = lienzo.offsetWidth;
  const alto  = lienzo.offsetHeight;
  vista.x = limitar(vista.x, ancho * (1 - vista.escala), 0);
  vista.y = limitar(vista.y, alto  * (1 - vista.escala), 0);
}

function hacerZoom(nuevaEscala, clientX, clientY) {
  const anterior = vista.escala;
  const escala = limitar(nuevaEscala, CONFIG.zoomMin, CONFIG.zoomMax);
  if (escala === anterior) return;

  const p = aPuntoLocal(clientX, clientY);
  // Punto del contenido que esta bajo el dedo/cursor
  const contenidoX = (p.x - vista.x) / anterior;
  const contenidoY = (p.y - vista.y) / anterior;

  vista.escala = escala;
  vista.x = p.x - contenidoX * escala;
  vista.y = p.y - contenidoY * escala;

  limitarDesplazamiento();
  aplicarVista();
}

/**
 * Coloca la vista en el acercamiento inicial. Por defecto encuadra un
 * punto al azar del fondo, asi cada partida empieza en una zona distinta.
 */
function reiniciarVista(aleatorio_ = false) {
  vista.escala = limitar(CONFIG.zoomInicial, CONFIG.zoomMin, CONFIG.zoomMax);

  const ancho = lienzo.offsetWidth;
  const alto  = lienzo.offsetHeight;

  // Centrado: deja el mismo margen oculto a cada lado
  vista.x = ancho * (1 - vista.escala) / 2;
  vista.y = alto  * (1 - vista.escala) / 2;

  if (aleatorio_ && CONFIG.inicioAleatorio) {
    // Desplaza el encuadre a un punto cualquiera del recorrido posible
    vista.x = ancho * (1 - vista.escala) * Math.random();
    vista.y = alto  * (1 - vista.escala) * Math.random();
  }

  limitarDesplazamiento();
  aplicarVista();
}

/**
 * Da al #lienzo exactamente el tamano que ocupa la imagen dentro del
 * escenario (tipo "contain", calculado a mano). Es lo que garantiza que
 * la capa de patos coincida al pixel con el fondo en cualquier pantalla,
 * al rotar la tableta y al entrar o salir de pantalla completa.
 */
function ajustarLienzo() {
  const anchoNatural = fondo.naturalWidth;
  const altoNatural  = fondo.naturalHeight;
  if (!anchoNatural || !altoNatural) return;   // la imagen aun no carga

  const dispAncho = escenario.clientWidth;
  const dispAlto  = escenario.clientHeight;
  if (!dispAncho || !dispAlto) return;

  const proporcion = anchoNatural / altoNatural;

  let ancho = dispAncho;
  let alto  = ancho / proporcion;

  if (alto > dispAlto) {
    alto  = dispAlto;
    ancho = alto * proporcion;
  }

  lienzo.style.width  = Math.round(ancho) + 'px';
  lienzo.style.height = Math.round(alto) + 'px';

  limitarDesplazamiento();
  aplicarVista();
}

function distanciaEntre(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function centroEntre(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

escenario.addEventListener('pointerdown', (ev) => {
  punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  escenario.setPointerCapture(ev.pointerId);

  if (punteros.size === 1) {
    huboMovimiento = false;
  } else if (punteros.size === 2) {
    const [a, b] = [...punteros.values()];
    distanciaInicial = distanciaEntre(a, b);
    escalaInicial = vista.escala;
    centroInicial = centroEntre(a, b);
    huboMovimiento = true;   // con dos dedos nunca se atrapa un pato
  }
});

escenario.addEventListener('pointermove', (ev) => {
  if (!punteros.has(ev.pointerId)) return;

  const previo = punteros.get(ev.pointerId);
  const dx = ev.clientX - previo.x;
  const dy = ev.clientY - previo.y;
  punteros.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });

  if (punteros.size === 2) {
    // ---- Pellizco: zoom + arrastre simultaneo ----
    const [a, b] = [...punteros.values()];
    const distancia = distanciaEntre(a, b);
    const centro = centroEntre(a, b);

    if (distanciaInicial > 0) {
      const objetivo = escalaInicial * (distancia / distanciaInicial);
      hacerZoom(objetivo, centro.x, centro.y);
    }

    // Desplazamiento del centro entre los dos dedos
    if (centroInicial) {
      vista.x += centro.x - centroInicial.x;
      vista.y += centro.y - centroInicial.y;
      limitarDesplazamiento();
      aplicarVista();
    }
    centroInicial = centro;
    return;
  }

  if (punteros.size === 1) {
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
      if (Math.hypot(dx, dy) > 0) huboMovimiento = huboMovimiento || Math.hypot(dx, dy) > 2;
    }
    // Arrastrar para recorrer el fondo
    if (vista.escala > 1.001) {
      vista.x += dx;
      vista.y += dy;
      limitarDesplazamiento();
      aplicarVista();
    }
  }
});

function soltarPuntero(ev) {
  const era = punteros.size;
  punteros.delete(ev.pointerId);

  if (punteros.size < 2) {
    distanciaInicial = 0;
    centroInicial = null;
  }

  // Toque limpio con un solo dedo => intento de atrapar un pato
  if (era === 1 && !huboMovimiento && ev.type === 'pointerup') {
    const objetivo = document.elementFromPoint(ev.clientX, ev.clientY);
    const pato = objetivo && objetivo.closest ? objetivo.closest('.pato') : null;
    if (pato) atraparPato(pato);
  }
}

escenario.addEventListener('pointerup', soltarPuntero);
escenario.addEventListener('pointercancel', soltarPuntero);

// Zoom con la rueda del raton (y trackpad)
escenario.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  const factor = ev.deltaY < 0 ? 1.15 : 1 / 1.15;
  hacerZoom(vista.escala * factor, ev.clientX, ev.clientY);
}, { passive: false });

// Doble toque / doble clic: acercar o volver al tamano original
let ultimoToque = 0;
escenario.addEventListener('pointerup', (ev) => {
  const ahora = Date.now();
  if (ahora - ultimoToque < 300 && !huboMovimiento) {
    if (vista.escala > CONFIG.zoomMin + 0.01) reiniciarVista();
    else hacerZoom(vista.escala * 2, ev.clientX, ev.clientY);
    ultimoToque = 0;
  } else {
    ultimoToque = ahora;
  }
});

/* =============================================================
   Colocacion de patos
   ============================================================= */
function sortearPosiciones(cantidad) {
  const puestos = [];
  let intentos = 0;

  while (puestos.length < cantidad && intentos < 3000) {
    intentos++;

    const zona = CONFIG.zonas[Math.floor(Math.random() * CONFIG.zonas.length)];
    const tam  = aleatorio(CONFIG.tamanoMin, CONFIG.tamanoMax);

    // Margen para que el pato no se salga de la zona
    const x = aleatorio(zona.x, zona.x + Math.max(0, zona.ancho - tam));
    const y = aleatorio(zona.y, zona.y + Math.max(0, zona.alto - tam * 1.2));

    const choca = puestos.some((p) => Math.hypot(p.x - x, p.y - y) < CONFIG.separacionMin);

    // Si ya costo mucho, aceptamos posiciones mas juntas para no trabarnos
    if (choca && intentos < 2000) continue;

    puestos.push({ x: x, y: y, tam: tam });
  }

  return puestos;
}

function pintarPatos() {
  capaPatos.innerHTML = '';
  elPistas.innerHTML = '';

  sortearPosiciones(CONFIG.totalPatos).forEach((pos, i) => {
    const pato = document.createElement('div');
    pato.className = 'pato';
    pato.dataset.indice = String(i);
    pato.setAttribute('role', 'button');
    pato.setAttribute('aria-label', 'Pato escondido');

    const giro = aleatorio(-CONFIG.giroMax, CONFIG.giroMax);
    const espejo = CONFIG.espejoAleatorio && Math.random() < 0.5 ? -1 : 1;

    pato.style.left  = pos.x + '%';
    pato.style.top   = pos.y + '%';
    pato.style.width = pos.tam + '%';
    pato.style.aspectRatio = '1 / 1';
    pato.style.setProperty('--giro', giro.toFixed(1) + 'deg');
    pato.style.setProperty('--espejo', String(espejo));

    // Camuflaje, con una pizca de variacion por pato
    const cam = CONFIG.camuflaje;
    const opacidad = limitar(
      cam.opacidad + aleatorio(-cam.variacionOpacidad, cam.variacionOpacidad),
      0.15, 1
    );
    pato.style.setProperty('--opacidad', opacidad.toFixed(2));
    pato.style.setProperty('--mezcla', cam.mezcla);
    pato.style.setProperty('--saturacion', String(cam.saturacion));
    pato.style.setProperty('--contraste', String(cam.contraste));
    pato.style.backgroundImage = 'url("' + CONFIG.imagenPato + '")';
    // Area de toque un poco mayor que el dibujo, para que sean pequenos
    // de ver pero comodos de atrapar con el dedo
    pato.style.padding = CONFIG.margenToque + 'px';
    pato.style.margin  = '-' + CONFIG.margenToque + 'px';

    capaPatos.appendChild(pato);

    const pista = document.createElement('span');
    pista.className = 'pista';
    elPistas.appendChild(pista);
  });
}

/* =============================================================
   Interaccion
   ============================================================= */
function atraparPato(pato) {
  if (!estado.jugando) return;
  if (pato.classList.contains('encontrado')) return;

  pato.classList.add('encontrado');
  sonarCuack();
  vibrar();

  const caja = pato.getBoundingClientRect();
  lanzarConfeti(caja.left + caja.width / 2, caja.top + caja.height / 2);

  estado.encontrados++;
  elEncontrados.textContent = String(estado.encontrados);
  EnVivo.progreso(estado.encontrados);

  const pista = elPistas.children[estado.encontrados - 1];
  if (pista) pista.classList.add('ok');

  setTimeout(() => pato.remove(), 500);

  if (estado.encontrados >= CONFIG.totalPatos) terminarPartida(true);
}

/* =============================================================
   Cronometro
   ============================================================= */
/* Cuanto queda en el reloj (o cuanto lleva, si no hay limite) */
function tiempoMostrado() {
  if (CONFIG.tiempoLimite > 0) {
    return Math.max(0, CONFIG.tiempoLimite - estado.transcurrido);
  }
  return estado.transcurrido;
}

/* Verde normal, ambar cuando queda poco, rojo en el ultimo tramo */
function pintarReloj() {
  elCrono.textContent = formatearTiempo(tiempoMostrado());
  elCrono.classList.remove('ambar', 'rojo');
  if (CONFIG.tiempoLimite <= 0) return;
  const queda = tiempoMostrado();
  if (queda <= CONFIG.avisoRojo) elCrono.classList.add('rojo');
  else if (queda <= CONFIG.avisoAmbar) elCrono.classList.add('ambar');
}

function tick() {
  estado.transcurrido = performance.now() - estado.inicio;
  pintarReloj();

  if (CONFIG.tiempoLimite > 0 && estado.transcurrido >= CONFIG.tiempoLimite) {
    seAcaboElTiempo();
    return;
  }
  estado.rafCrono = requestAnimationFrame(tick);
}

/* ---------- Se acabo el tiempo ----------
   Igual que en los lentes: la escena se tine de verde y los patos que
   faltaban aparecen sin camuflaje, para que el jugador vea donde
   estaban. Despues se muestra el resumen.                            */
function seAcaboElTiempo() {
  if (!estado.jugando || estado.revelando) return;
  estado.revelando = true;
  estado.jugando = false;
  estado.transcurrido = CONFIG.tiempoLimite;
  detenerCrono();
  pintarReloj();

  sonarTiempoFuera();
  vibrar();

  document.body.classList.add('tiempo-fuera');
  capaPatos.querySelectorAll('.pato:not(.encontrado)')
           .forEach((p) => p.classList.add('revelado'));

  clearTimeout(estado.tempRevelado);
  estado.tempRevelado = setTimeout(() => {
    apagarRevelado();
    terminarPartida(false);
  }, CONFIG.segundosRevelado * 1000);
}

/* Quita el revelado y cancela su temporizador, para que una partida
   nueva nunca herede el final de la anterior. */
function apagarRevelado() {
  clearTimeout(estado.tempRevelado);
  estado.tempRevelado = null;
  estado.revelando = false;
  document.body.classList.remove('tiempo-fuera');
  capaPatos.querySelectorAll('.pato.revelado')
           .forEach((p) => p.classList.remove('revelado'));
}

function iniciarCrono() {
  estado.inicio = performance.now();
  cancelAnimationFrame(estado.rafCrono);
  tick();
}

function detenerCrono() {
  cancelAnimationFrame(estado.rafCrono);
  estado.rafCrono = null;
}

/* =============================================================
   Partida
   ============================================================= */
function nuevaPartida() {
  detenerCrono();
  apagarRevelado();
  estado.jugando = true;
  estado.encontrados = 0;
  estado.transcurrido = 0;
  estado.gano = false;
  EnVivo.iniciar(CONFIG.totalPatos, 'tableta');
  if (estado.nombre) EnVivo.nombre(estado.nombre);

  elEncontrados.textContent = '0';
  pintarReloj();

  ajustarLienzo();
  pintarPatos();       // posiciones nuevas en cada partida
  reiniciarVista(true);  // y un encuadre de inicio distinto
  iniciarCrono();

  cerrarModal('#modal-fin');
  cerrarModal('#modal-inicio');
  cerrarModal('#modal-ranking');

  const aviso = $('#aviso-guardado');
  aviso.textContent = '';
  aviso.className = 'aviso';
  $('#btn-guardar').disabled = false;
}

function terminarPartida(gano) {
  estado.jugando = false;
  estado.gano = !!gano;
  detenerCrono();
  estado.ultimoTiempo = Math.round(estado.transcurrido);
  EnVivo.terminar(gano);

  const titulo  = $('#titulo-fin');
  const formu   = $('#form-nombre');
  const aviso   = $('#aviso-guardado');
  const detalle = $('#detalle-fin');

  if (gano) {
    sonarFinal();
    lluviaConfeti();
    titulo.textContent = '\u00A1Los encontraste todos! \uD83C\uDF89';
    detalle.textContent = CONFIG.tiempoLimite > 0
      ? 'Te sobraron ' + formatearTiempo(tiempoMostrado()) + '.'
      : '';
    formu.hidden = false;
    aviso.textContent = '';
    aviso.className = 'aviso';
    $('#btn-guardar').disabled = false;
  } else {
    // Igual que en los lentes: las partidas incompletas no van al ranking,
    // porque los tiempos no serian comparables entre si.
    titulo.textContent = 'Se acab\u00F3 el tiempo \u23F1\uFE0F';
    detalle.textContent = 'Encontraste ' + estado.encontrados + ' de ' +
                          CONFIG.totalPatos + ' patos.';
    formu.hidden = true;
    aviso.textContent = 'No se guarda: la partida no se complet\u00F3';
    aviso.className = 'aviso err';
  }

  setTimeout(() => {
    $('#tiempo-final').textContent = formatearTiempo(
      gano ? estado.ultimoTiempo : CONFIG.tiempoLimite
    );
    abrirModal('#modal-fin');
    // Si el nombre ya se escribio en la portada, se guarda sin volver a preguntar
    if (gano && estado.nombre) {
      $('#nombre').value = estado.nombre;
      guardarTiempo();
    } else if (gano) {
      $('#nombre').focus();
    }
  }, gano ? 700 : 300);
}

/* =============================================================
   Confeti
   ============================================================= */
let particulas = [];
let rafConfeti = null;
// Paleta de marca para el confeti (MongoDB)
const COLORES = ['#00ED64', '#00A35C', '#00684A', '#C0FAE6', '#E3FCF7', '#FFFFFF'];

function ajustarLienzoConfeti() {
  const dpr = window.devicePixelRatio || 1;
  lienzoConfeti.width  = window.innerWidth * dpr;
  lienzoConfeti.height = window.innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function lanzarConfeti(x, y, cantidad) {
  cantidad = cantidad || 46;
  for (let i = 0; i < cantidad; i++) {
    const angulo = Math.random() * Math.PI * 2;
    const fuerza = aleatorio(3, 12);
    particulas.push({
      x: x, y: y,
      vx: Math.cos(angulo) * fuerza,
      vy: Math.sin(angulo) * fuerza - 3,
      tam: aleatorio(5, 11),
      giro: aleatorio(0, Math.PI * 2),
      vGiro: aleatorio(-0.3, 0.3),
      color: COLORES[Math.floor(Math.random() * COLORES.length)],
      vida: 1
    });
  }
  if (!rafConfeti) animarConfeti();
}

function lluviaConfeti() {
  const ancho = window.innerWidth;
  for (let i = 0; i < 160; i++) {
    particulas.push({
      x: aleatorio(0, ancho),
      y: aleatorio(-window.innerHeight, 0),
      vx: aleatorio(-1.5, 1.5),
      vy: aleatorio(2, 6),
      tam: aleatorio(6, 13),
      giro: aleatorio(0, Math.PI * 2),
      vGiro: aleatorio(-0.2, 0.2),
      color: COLORES[Math.floor(Math.random() * COLORES.length)],
      vida: 1
    });
  }
  if (!rafConfeti) animarConfeti();
}

function animarConfeti() {
  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  particulas = particulas.filter((p) => p.vida > 0 && p.y < window.innerHeight + 60);

  particulas.forEach((p) => {
    p.vx *= 0.985;
    p.vy += 0.32;          // gravedad
    p.x  += p.vx;
    p.y  += p.vy;
    p.giro += p.vGiro;
    p.vida -= 0.006;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.giro);
    ctx.globalAlpha = Math.max(0, p.vida);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.tam / 2, -p.tam / 4, p.tam, p.tam / 2);
    ctx.restore();
  });

  if (particulas.length) {
    rafConfeti = requestAnimationFrame(animarConfeti);
  } else {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    rafConfeti = null;
  }
}

/* =============================================================
   Ranking
   ============================================================= */
function escapar(texto) {
  return String(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function cargarRanking(destacarNombre, destacarMs) {
  const caja = $('#tabla-ranking');
  caja.innerHTML = 'Cargando...';

  try {
    const res = await fetch('api.php?accion=ranking&limite=10', { cache: 'no-store' });
    const datos = await res.json();

    if (!datos.ok) throw new Error(datos.error || 'Error');

    if (!datos.ranking.length) {
      caja.innerHTML = '<p class="vacio">Todavia no hay tiempos registrados. &iexcl;Se el primero!</p>';
      return;
    }

    const filas = datos.ranking.map((r, i) => {
      const esMio = destacarNombre &&
                    r.nombre === destacarNombre &&
                    Number(r.milisegundos) === destacarMs;
      const medalla = ['\u{1F947}', '\u{1F948}', '\u{1F949}'][i] || (i + 1);
      return '<tr class="' + (esMio ? 'destacada' : '') + '">' +
               '<td class="pos">' + medalla + '</td>' +
               '<td>' + escapar(r.nombre) + '</td>' +
               '<td class="marca">' + formatearTiempo(Number(r.milisegundos)) + '</td>' +
             '</tr>';
    }).join('');

    caja.innerHTML =
      '<table><thead><tr><th>#</th><th>Jugador</th>' +
      '<th style="text-align:right">Tiempo</th></tr></thead>' +
      '<tbody>' + filas + '</tbody></table>';
  } catch (e) {
    caja.innerHTML = '<p class="vacio">No se pudo cargar el ranking.<br><small>' +
                     escapar(e.message) + '</small></p>';
  }
}

async function guardarTiempo(ev) {
  if (ev && ev.preventDefault) ev.preventDefault();

  const nombre = $('#nombre').value.trim();
  const aviso  = $('#aviso-guardado');
  const boton  = $('#btn-guardar');

  if (!nombre) {
    aviso.textContent = 'Escribe tu nombre.';
    aviso.className = 'aviso err';
    return;
  }

  boton.disabled = true;
  aviso.textContent = 'Guardando...';
  aviso.className = 'aviso';

  try {
    const res = await fetch('api.php?accion=guardar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nombre: nombre,
        milisegundos: estado.ultimoTiempo,
        patos: CONFIG.totalPatos
      })
    });
    const datos = await res.json();

    if (!datos.ok) throw new Error(datos.error || 'No se pudo guardar');

    estado.nombre = nombre;
    EnVivo.nombre(nombre);
    recordarNombre(nombre);
    aviso.textContent = 'Guardado. Posicion #' + datos.posicion + ' del ranking.';
    aviso.className = 'aviso ok';

    setTimeout(() => {
      cerrarModal('#modal-fin');
      abrirModal('#modal-ranking');
      cargarRanking(nombre, estado.ultimoTiempo);
    }, 900);
  } catch (e) {
    aviso.textContent = 'Error: ' + e.message;
    aviso.className = 'aviso err';
    boton.disabled = false;
  }
}

/* =============================================================
   Nombre del jugador
   -------------------------------------------------------------
   Igual que en la version de lentes: se escribe una sola vez en
   la portada y queda recordado en la tableta, asi el ranking se
   guarda solo al terminar.
   ============================================================= */
function recordarNombre(nombre) {
  try { localStorage.setItem('patos_nombre', nombre); } catch (e) {}
}

function nombreRecordado() {
  try { return localStorage.getItem('patos_nombre') || ''; } catch (e) { return ''; }
}

/* =============================================================
   Pantalla completa
   ============================================================= */
function alternarPantallaCompleta() {
  const el = document.documentElement;
  try {
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
    } else {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    }
  } catch (e) {
    console.warn('Pantalla completa no disponible', e);
  }
}

/* =============================================================
   Arranque
   ============================================================= */
function inicializar() {
  elTotal.textContent = String(CONFIG.totalPatos);
  $('#txt-total').textContent = String(CONFIG.totalPatos);

  // Etiqueta del reloj y aviso del limite (igual que en los lentes)
  const etqTiempo = $('#hud-etq-tiempo');
  if (etqTiempo) etqTiempo.textContent = CONFIG.tiempoLimite > 0 ? 'Restante' : 'Tiempo';

  const txtLimite = $('#txt-limite');
  if (txtLimite) {
    txtLimite.textContent = CONFIG.tiempoLimite > 0
      ? ' Tienes ' + formatearLimite(CONFIG.tiempoLimite) + ' minutos para encontrarlos.'
      : '';
  }

  // Nombre: se pide antes de jugar y se recuerda
  const campoNombre = $('#nombre-inicio');
  if (campoNombre) {
    campoNombre.value = nombreRecordado();
    estado.nombre = campoNombre.value.trim();
    campoNombre.addEventListener('input', () => {
      estado.nombre = campoNombre.value.trim();
      recordarNombre(estado.nombre);
    });
  }

  pintarReloj();          // el reloj arranca mostrando el limite (01:30.0)
  ajustarLienzoConfeti();
  precargarCuack();

  $('#btn-jugar').addEventListener('click', () => {
    audio();                       // desbloquea el sonido con el primer toque
    if (campoNombre) {
      estado.nombre = campoNombre.value.trim();
      recordarNombre(estado.nombre);
    }
    alternarPantallaCompleta();
    nuevaPartida();
  });
  $('#btn-reiniciar').addEventListener('click', nuevaPartida);
  $('#btn-otra').addEventListener('click', nuevaPartida);
  $('#btn-pantalla').addEventListener('click', alternarPantallaCompleta);

  $('#btn-ranking').addEventListener('click', () => {
    abrirModal('#modal-ranking');
    cargarRanking();
  });
  $('#btn-cerrar-ranking').addEventListener('click', () => cerrarModal('#modal-ranking'));

  $('#form-nombre').addEventListener('submit', guardarTiempo);

  // Evitar el menu contextual y el zoom nativo del navegador en tableta
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());

  function recalcular() {
    ajustarLienzoConfeti();
    ajustarLienzo();
  }

  let temporizador;
  window.addEventListener('resize', () => {
    recalcular();
    clearTimeout(temporizador);
    temporizador = setTimeout(recalcular, 200);
  });
  window.addEventListener('orientationchange', () => setTimeout(recalcular, 300));

  // Entrar y salir de pantalla completa cambia el alto disponible
  ['fullscreenchange', 'webkitfullscreenchange'].forEach((evt) => {
    document.addEventListener(evt, () => {
      recalcular();
      setTimeout(recalcular, 250);   // por si la transicion aun no termina
    });
  });

  // Si el navegador soporta ResizeObserver, seguimos el escenario en vivo
  if (window.ResizeObserver) {
    new ResizeObserver(ajustarLienzo).observe(escenario);
  }

  fondo.addEventListener('load', () => {
    ajustarLienzo();
    reiniciarVista(true);
  });

  fondo.addEventListener('error', () => {
    console.error('No se pudo cargar ' + CONFIG.imagenFondo);
  });
  fondo.src = CONFIG.imagenFondo;

  aplicarVista();
  cerrarSplash();
}

/**
 * Oculta la pantalla de arranque cuando el fondo ya esta cargado
 * (y como maximo a los 4 segundos, por si la imagen tarda mucho).
 */
function cerrarSplash() {
  const splash = document.getElementById('splash');
  if (!splash) return;

  let cerrado = false;
  const cerrar = () => {
    if (cerrado) return;
    cerrado = true;
    splash.classList.add('oculto');
    setTimeout(() => splash.remove(), 700);
  };

  // Minimo 1.6 s para que el logo se alcance a ver
  const minimo = new Promise((r) => setTimeout(r, 1600));
  const imagen = fondo.complete
    ? Promise.resolve()
    : new Promise((r) => {
        fondo.addEventListener('load', r, { once: true });
        fondo.addEventListener('error', r, { once: true });
      });

  Promise.all([minimo, imagen]).then(cerrar);
  setTimeout(cerrar, 4000);
}

inicializar();
