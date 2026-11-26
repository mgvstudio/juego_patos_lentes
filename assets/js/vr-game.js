/* =============================================================
   Encuentra los Patos - VR  (Meta Quest / WebXR con manos)
   -------------------------------------------------------------
   La escena es una PANTALLA CURVA gigante que envuelve al
   jugador. Los patos viven pegados a esa pantalla, camuflados
   igual que en la version 2D.

   Se atrapan APUNTANDO CON EL INDICE y haciendo PINZA
   (indice + pulgar). Los mandos de Quest funcionan igual con el
   gatillo, y en la PC se puede probar con el raton.

   CONFIG concentra todo lo ajustable.
   ============================================================= */
(function () {
'use strict';

/* =============================================================
   1. CONFIGURACION
   ============================================================= */
const CONFIG = {
  totalPatos: 5,

  imagenFondo: 'mundo3.jpg',   // panorama 3:1 que da la vuelta completa (360)
  imagenPato:  'pato.png',

  // Sonido al atrapar un pato. Si el archivo no carga, el juego usa un
  // cuack sintetizado de respaldo y no se rompe nada.
  sonidoPato:   'duck quack.mp3',
  volumenPato:  0.9,

  // ---- Pantalla curva ----
  // radio      : a que distancia (metros) queda la pantalla del jugador
  // arcoGrados : cuantos grados abarca a lo ancho. 360 = mundo completo
  //              alrededor del jugador (el panorama cierra sin costura).
  radio: 8,
  arcoGrados: 360,

  // ---- Patos ----
  // Tamano como % del ANCHO total de la pantalla curva.
  // En VR no hay zoom: conviene ser mas generoso que en la tableta.
  //   Facil   : 2.6 - 4.0
  //   Normal  : 1.8 - 2.8   <- actual
  //   Dificil : 1.3 - 2.0
  //   Experto : 0.9 - 1.5
  //   (con 360 grados el "ancho total" es enorme: valores chicos)
  tamanoMin: 0.9,
  tamanoMax: 1.4,
  giroMax: 22,              // giro aleatorio en grados (+/-)
  separacionMin: 6,         // separacion minima entre patos, % del ancho
  espejoAleatorio: true,

  // Zonas donde pueden esconderse (x, y, ancho, alto en % de la pantalla)
  zonas: [
    { x: 0, y: 20, ancho: 100, alto: 72 }
  ],

  // ---- Camuflaje (igual que en la version 2D) ----
  camuflaje: {
    // 1 = pato solido, 0.3 = casi transparente
    opacidad: 1,
    mezcla: 'normal',         // 'multiply' o 'normal'
    saturacion: 1,
    contraste: 1,
    variacionOpacidad: 0
  },

  // ---- Cuenta regresiva ----
  // Tiempo para encontrarlos todos, en milisegundos. 0 = sin limite.
  //   60000 = 1 minuto
  tiempoLimite: 60000,
  // Al agotarse, el entorno se tiñe de verde y los patos que falten
  // se muestran sin camuflaje durante estos segundos.
  segundosRevelado: 4,
  // Cuando queda menos de esto, el reloj cambia de color (avisos)
  avisoAmbar: 20000,
  avisoRojo: 10000,

  // ---- Punteria ----
  // El area tocable es mas grande que el dibujo (invisible), para que
  // no sea frustrante apuntar con la mano a 8 metros de distancia.
  toleranciaApuntado: 1.9,
  largoRayo: 30,

  // ---- Comodidad ----
  alturaOjosPorDefecto: 1.6   // si el visor no entrega 'local-floor'
};

/* =============================================================
   2. UTILIDADES
   ============================================================= */
const gr        = (d) => d * Math.PI / 180;
const aleatorio = (a, b) => Math.random() * (b - a) + a;
const limitar   = (v, a, b) => Math.min(b, Math.max(a, v));
const $         = (s) => document.querySelector(s);

/* Solo para anunciar el limite: "1 minuto", "1:30 minutos" */
function formatearLimite(ms) {
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  if (s === 0) return m + (m === 1 ? ' minuto' : ' minutos');
  return m + ':' + String(s).padStart(2, '0') + ' minutos';
}

function formatearTiempo(ms) {
  const t = Math.max(0, ms);
  const m = Math.floor(t / 60000);
  const s = Math.floor((t % 60000) / 1000);
  const d = Math.floor((t % 1000) / 100);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + d;
}

/* ---------- Paleta de marca ---------- */
const COLOR = {
  verde:    '#00ED64',
  verdeOsc: '#00684A',
  verdeMed: '#00A35C',
  azul:     '#001E2B',
  panel:    '#112733',
  borde:    '#1C2D38',
  texto:    '#FFFFFF',
  tenue:    '#8E9A98',
  ambar:    '#FFC010'
};

const FUENTE_UI     = "'Euclid Circular A', 'Everett', system-ui, sans-serif";
const FUENTE_TITULO = "'MongoDB Value Serif', 'Everett', Georgia, serif";
const FUENTE_CIFRAS = "'Source Code Pro', ui-monospace, monospace";

/* ---------- Sonido (sintetizado, sin archivos) ---------- */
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

/* ---------- Cuack real: duck quack.mp3 ---------- */
let datosCuack = null;      // mp3 sin decodificar
let bufferCuack = null;     // ya decodificado y listo
let decodificando = false;

function precargarCuack() {
  // encodeURI porque el archivo tiene un espacio en el nombre
  fetch(encodeURI(CONFIG.sonidoPato))
    .then(r => { if (!r.ok) throw new Error('no se encontro'); return r.arrayBuffer(); })
    .then(b => { datosCuack = b; prepararCuack(); })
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

function sonarClic() {
  const a = audio(); if (!a) return;
  const t = a.currentTime;
  const osc = a.createOscillator(), vol = a.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(880, t);
  vol.gain.setValueAtTime(0.0001, t);
  vol.gain.exponentialRampToValueAtTime(0.18, t + 0.008);
  vol.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  osc.connect(vol); vol.connect(a.destination);
  osc.start(t); osc.stop(t + 0.1);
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

/* =============================================================
   3. ESTADO
   ============================================================= */
const estado = {
  fase: 'cargando',        // cargando | listo | jugando | revelando | fin | ranking
  gano: false,             // termino por encontrarlos todos, o por tiempo
  encontrados: 0,
  inicio: 0,
  transcurrido: 0,
  ultimoTiempo: 0,
  nombre: '',
  mensajeGuardado: '',
  enXR: false,
  pendienteRecentrar: 0
};

/* =============================================================
   4. ESCENA BASE
   ============================================================= */
let renderer, escena, camara, mundo, pantalla, bordePantalla, brilloVerde;
let texturaPato, texturaFondo, aspectoPato = 1, maxAniso = 1;
let imagenPatoLimpia = null;   // pato.png sin camuflaje, para el icono del marcador
let ANCHO_ARCO = 0, ALTO_PANTALLA = 0;

const patos       = [];   // { grupo, arte, golpe, atrapado }
const objetivos   = [];   // lo que el rayo puede tocar en la fase actual
const animaciones = [];   // { t, dur, paso(f), fin() }

// Colores del tinte verde de "se acabo el tiempo"
const BLANCO    = new THREE.Color(0xffffff);   // sin efecto
const VERDE_LUZ = new THREE.Color('#7BFFB4');  // entorno iluminado de verde

const raycaster = new THREE.Raycaster();
const _m4  = new THREE.Matrix4();
const _v3  = new THREE.Vector3();
const _v3b = new THREE.Vector3();

function crearRenderer() {
  renderer = new THREE.WebGLRenderer({
    canvas: $('#lienzo3d'),
    antialias: true,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType('local-floor');
  maxAniso = renderer.capabilities.getMaxAnisotropy();

  escena = new THREE.Scene();
  escena.background = new THREE.Color(COLOR.azul);

  camara = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 200);
  escena.add(camara);          // el HUD cuelga de la camara

  mundo = new THREE.Group();   // pantalla curva + patos
  escena.add(mundo);
}

/* ---------- Geometria de la pantalla curva ----------
   Se construye a mano para tener una funcion exacta que
   convierte (u, v) del cuadro 2D en un punto del espacio.      */
function geometriaCurva(radio, arco, alto, segX, segY) {
  const g = new THREE.BufferGeometry();
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= segY; j++) {
    const v = j / segY;                       // 0 arriba, 1 abajo
    for (let i = 0; i <= segX; i++) {
      const u = i / segX;
      const a = (u - 0.5) * arco;
      pos.push(Math.sin(a) * radio, (0.5 - v) * alto, -Math.cos(a) * radio);
      uv.push(u, 1 - v);
    }
  }
  for (let j = 0; j < segY; j++) {
    for (let i = 0; i < segX; i++) {
      const a = j * (segX + 1) + i, b = a + 1, c = a + segX + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* (u, v) del cuadro 2D -> punto 3D sobre la pantalla curva */
function puntoEnPantalla(u, v, radio) {
  const a = (u - 0.5) * gr(CONFIG.arcoGrados);
  return new THREE.Vector3(
    Math.sin(a) * radio,
    (0.5 - v) * ALTO_PANTALLA,
    -Math.cos(a) * radio
  );
}

function construirPantalla(textura, aspecto) {
  const arco = gr(CONFIG.arcoGrados);
  ANCHO_ARCO    = CONFIG.radio * arco;
  ALTO_PANTALLA = ANCHO_ARCO / aspecto;

  pantalla = new THREE.Mesh(
    geometriaCurva(CONFIG.radio, arco, ALTO_PANTALLA, 128, 40),
    new THREE.MeshBasicMaterial({ map: textura, side: THREE.DoubleSide, toneMapped: false })
  );
  mundo.add(pantalla);

  /* Capa que tiñe de verde TODA la escena cuando se acaba el tiempo.
     Va justo delante del fondo pero DETRAS de los patos (radio - 0.02
     contra radio - 0.05), asi el entorno brilla y los patos quedan
     limpios encima, bien visibles.                                    */
  // Se tiñe multiplicando: sobre una ilustracion clara, el aditivo no
  // se nota, mientras que el multiplicado sí baña todo de verde.
  // Como el multiplicado ignora el alfa, la intensidad se anima
  // moviendo el COLOR entre blanco (sin efecto) y verde.
  brilloVerde = new THREE.Mesh(
    geometriaCurva(CONFIG.radio - 0.02, arco, ALTO_PANTALLA, 96, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffffff, side: THREE.DoubleSide,
      transparent: true,                 // para que vaya tras el fondo opaco
      blending: THREE.MultiplyBlending,
      depthWrite: false, toneMapped: false
    })
  );
  brilloVerde.renderOrder = 1;      // antes que los patos (renderOrder 2)
  brilloVerde.visible = false;
  mundo.add(brilloVerde);

  // Halo verde detras de la escena: marca donde termina el mundo.
  // En 360 grados no hay borde lateral, asi que no se dibuja.
  if (CONFIG.arcoGrados >= 360) {
    bordePantalla = new THREE.Group();
    mundo.add(bordePantalla);
    return;
  }
  bordePantalla = new THREE.Mesh(
    geometriaCurva(CONFIG.radio + 0.06, arco * 1.015, ALTO_PANTALLA * 1.02, 96, 10),
    new THREE.MeshBasicMaterial({
      color: COLOR.verdeOsc, side: THREE.DoubleSide,
      transparent: true, opacity: 0.4, toneMapped: false
    })
  );
  mundo.add(bordePantalla);
}

/* ---------- Textura del pato con el camuflaje ya aplicado ---------- */
function prepararTexturaPato(img) {
  const cam = CONFIG.camuflaje;
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext('2d');
  // El filtro de canvas replica saturacion/contraste de la version CSS
  try { g.filter = 'saturate(' + cam.saturacion + ') contrast(' + cam.contraste + ')'; } catch (e) {}
  g.drawImage(img, 0, 0);
  aspectoPato = img.naturalWidth / img.naturalHeight;

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.needsUpdate = true;
  return t;
}

function materialPato(opacidad) {
  const m = new THREE.MeshBasicMaterial({
    map: texturaPato,
    transparent: true,
    opacity: opacidad,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false
  });
  if (CONFIG.camuflaje.mezcla === 'multiply') {
    // Multiplicado que respeta el alfa del PNG:
    //   resultado = fondo * color + fondo * (1 - alfa)
    m.blending      = THREE.CustomBlending;
    m.blendEquation = THREE.AddEquation;
    m.blendSrc      = THREE.DstColorFactor;
    m.blendDst      = THREE.OneMinusSrcAlphaFactor;
  }
  return m;
}

/* ---------- Reparto de los patos sobre la pantalla ---------- */
function repartirPatos() {
  limpiarPatos();
  const puestos = [];
  const relacion = ALTO_PANTALLA / ANCHO_ARCO;   // para medir en % del ancho

  for (let i = 0; i < CONFIG.totalPatos; i++) {
    let u = 0.5, v = 0.5, intentos = 0;
    do {
      const z = CONFIG.zonas[Math.floor(Math.random() * CONFIG.zonas.length)];
      u = aleatorio(z.x, z.x + z.ancho) / 100;
      v = aleatorio(z.y, z.y + z.alto) / 100;
      intentos++;
    } while (
      intentos < 500 &&
      puestos.some(p => Math.hypot((p.u - u) * 100, (p.v - v) * 100 * relacion) < CONFIG.separacionMin)
    );
    puestos.push({ u, v });

    const ancho = ANCHO_ARCO * aleatorio(CONFIG.tamanoMin, CONFIG.tamanoMax) / 100;
    const alto  = ancho / aspectoPato;

    const grupo = new THREE.Group();
    grupo.position.copy(puntoEnPantalla(u, v, CONFIG.radio - 0.05));
    grupo.lookAt(0, grupo.position.y, 0);          // encara al jugador
    grupo.rotateZ(gr(aleatorio(-CONFIG.giroMax, CONFIG.giroMax)));

    const cam = CONFIG.camuflaje;
    const op = limitar(
      cam.opacidad + aleatorio(-cam.variacionOpacidad, cam.variacionOpacidad), 0.15, 1
    );

    const arte = new THREE.Mesh(new THREE.PlaneGeometry(ancho, alto), materialPato(op));
    arte.renderOrder = 2;
    if (CONFIG.espejoAleatorio && Math.random() < 0.5) arte.scale.x = -1;
    grupo.add(arte);

    // Area tocable invisible, mas grande que el dibujo
    const golpe = new THREE.Mesh(
      new THREE.PlaneGeometry(ancho * CONFIG.toleranciaApuntado, alto * CONFIG.toleranciaApuntado),
      new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 })
    );
    golpe.position.z = 0.03;
    grupo.add(golpe);

    mundo.add(grupo);

    const pato = { grupo, arte, golpe, ancho, alto, atrapado: false, apuntado: false };
    golpe.userData.pato = pato;
    patos.push(pato);
  }
}

function limpiarPatos() {
  patos.forEach(p => {
    mundo.remove(p.grupo);
    p.arte.geometry.dispose();  p.arte.material.dispose();
    if (p.anillo) { p.anillo.geometry.dispose(); p.anillo.material.dispose(); }
    p.golpe.geometry.dispose(); p.golpe.material.dispose();
  });
  patos.length = 0;
}

/* =============================================================
   5. PANELES (interfaz dibujada en canvas y pegada a un plano)
   ============================================================= */
function crearLienzoPanel(anchoM, altoM, ppm) {
  const c = document.createElement('canvas');
  c.width  = Math.round(anchoM * ppm);
  c.height = Math.round(altoM * ppm);
  return c;
}

function crearPanel(anchoM, altoM, ppm) {
  ppm = ppm || 700;
  const c = crearLienzoPanel(anchoM, altoM, ppm);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;

  const malla = new THREE.Mesh(
    new THREE.PlaneGeometry(anchoM, altoM),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthTest: false })
  );
  malla.renderOrder = 20;
  malla.userData.lienzo = c;
  malla.userData.g   = c.getContext('2d');
  malla.userData.tex = tex;
  malla.userData.ppm = ppm;
  return malla;
}

function rectRedondo(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y,     x + w, y + h, r);
  g.arcTo(x + w, y + h, x,     y + h, r);
  g.arcTo(x,     y + h, x,     y,     r);
  g.arcTo(x,     y,     x + w, y,     r);
  g.closePath();
}

function fondoPanel(malla, opciones) {
  const o = opciones || {};
  const g = malla.userData.g, c = malla.userData.lienzo;
  g.clearRect(0, 0, c.width, c.height);
  g.fillStyle = o.fondo || 'rgba(17,39,51,0.94)';
  rectRedondo(g, 4, 4, c.width - 8, c.height - 8, o.radio || 34);
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = o.borde || COLOR.borde;
  g.stroke();
}

function texto(g, txt, x, y, opciones) {
  const o = opciones || {};
  g.fillStyle = o.color || COLOR.texto;
  g.font = (o.peso || '400') + ' ' + (o.tam || 30) + 'px ' + (o.fuente || FUENTE_UI);
  g.textAlign = o.alinear || 'center';
  g.textBaseline = o.base || 'middle';
  g.fillText(txt, x, y);
}

function textoEnvuelto(g, txt, x, y, anchoMax, salto, opciones) {
  const palabras = String(txt).split(' ');
  let linea = '', filas = [];
  const o = opciones || {};
  g.font = (o.peso || '400') + ' ' + (o.tam || 26) + 'px ' + (o.fuente || FUENTE_UI);
  palabras.forEach(p => {
    const prueba = linea ? linea + ' ' + p : p;
    if (g.measureText(prueba).width > anchoMax && linea) { filas.push(linea); linea = p; }
    else linea = prueba;
  });
  if (linea) filas.push(linea);
  filas.forEach((f, i) => texto(g, f, x, y + i * salto, o));
  return filas.length * salto;
}

/* ---------- Botones 3D ---------- */
function crearBoton(txt, anchoM, altoM, principal, alPulsar) {
  const b = crearPanel(anchoM, altoM, 520);
  b.userData.esBoton   = true;
  b.userData.alPulsar  = alPulsar;
  b.userData.senalado  = false;
  b.userData.principal = principal;
  b.userData.texto     = txt;
  b.renderOrder = 22;
  pintarBoton(b);
  return b;
}

function pintarBoton(b) {
  const g = b.userData.g, c = b.userData.lienzo;
  const sen = b.userData.senalado;
  g.clearRect(0, 0, c.width, c.height);

  if (b.userData.principal) {
    g.fillStyle = sen ? '#5FFF9E' : COLOR.verde;
    rectRedondo(g, 6, 6, c.width - 12, c.height - 12, c.height / 2);
    g.fill();
    texto(g, b.userData.texto, c.width / 2, c.height / 2,
          { color: COLOR.azul, tam: Math.round(c.height * 0.36), peso: '600' });
  } else {
    g.fillStyle = sen ? 'rgba(0,237,100,0.20)' : 'rgba(0,30,43,0.75)';
    rectRedondo(g, 6, 6, c.width - 12, c.height - 12, c.height / 2);
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = sen ? COLOR.verde : COLOR.borde;
    g.stroke();
    texto(g, b.userData.texto, c.width / 2, c.height / 2,
          { color: sen ? COLOR.verde : COLOR.texto, tam: Math.round(c.height * 0.32), peso: '500' });
  }
  b.userData.tex.needsUpdate = true;
  b.scale.setScalar(sen ? 1.05 : 1);
}

/* ---------- Colocar un grupo justo enfrente del jugador ---------- */
function colocarFrente(obj, distancia, alturaRelativa) {
  camara.getWorldPosition(_v3);
  camara.getWorldDirection(_v3b);
  _v3b.y = 0;
  if (_v3b.lengthSq() < 1e-6) _v3b.set(0, 0, -1);
  _v3b.normalize();
  obj.position.set(
    _v3.x + _v3b.x * distancia,
    _v3.y + (alturaRelativa || 0),
    _v3.z + _v3b.z * distancia
  );
  obj.lookAt(_v3.x, obj.position.y, _v3.z);
}

/* =============================================================
   6. INTERFAZ DENTRO DEL VISOR
   ============================================================= */
let hud, hudBtnCentrar, hudBtnReiniciar;
let panelInicio, panelFin;
let fondoInicio, fondoFin;
let btnEmpezar, btnOtra;
let ultimoHud = 0;

function construirInterfaz() {
  /* ----- HUD pegado a la camara ----- */
  hud = new THREE.Group();
  const marcador = crearPanel(0.48, 0.115, 900);   // 432 x 103 px de lienzo
  marcador.userData.pintar = () => {
    const g = marcador.userData.g, c = marcador.userData.lienzo;
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(0,30,43,0.72)';
    rectRedondo(g, 0, 0, c.width, c.height, c.height / 2);
    g.fill();
    g.lineWidth = 2; g.strokeStyle = 'rgba(0,237,100,0.35)'; g.stroke();

    // Icono del pato, igual que en la version de tableta
    if (imagenPatoLimpia) {
      const alto = 64;
      const ancho = alto * aspectoPato;
      g.drawImage(imagenPatoLimpia, 14, (c.height - alto) / 2, ancho, alto);
    }

    texto(g, 'PATOS', 160, 34, { color: COLOR.tenue, tam: 22, peso: '500' });
    texto(g, estado.encontrados + ' / ' + CONFIG.totalPatos, 160, 70,
          { color: COLOR.verde, tam: 40, peso: '600', fuente: FUENTE_CIFRAS });

    g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(228, 16); g.lineTo(228, c.height - 16); g.stroke();

    texto(g, CONFIG.tiempoLimite > 0 ? 'RESTANTE' : 'TIEMPO', 330, 34,
          { color: COLOR.tenue, tam: 22, peso: '500' });
    texto(g, formatearTiempo(tiempoMostrado()), 330, 70,
          { color: colorDelReloj(), tam: 40, peso: '600', fuente: FUENTE_CIFRAS });

    marcador.userData.tex.needsUpdate = true;
  };
  marcador.userData.pintar();
  hud.add(marcador);

  // Botones siempre a mano, pegados al costado del marcador.
  // No estorban al apuntar porque el rayo da prioridad a los patos
  // (ver elegirGolpe): si hay un pato en la linea de tiro, gana el pato.
  hudBtnCentrar = crearBoton('Centrar', 0.135, 0.062, false, () => {
    sonarClic();
    estado.pendienteRecentrar = 1;
  });
  hudBtnCentrar.position.set(0.315, 0.034, 0.001);
  hud.add(hudBtnCentrar);

  // Reiniciar no arranca de golpe: vuelve a la pantalla de instrucciones,
  // para que el siguiente jugador las lea antes de empezar.
  hudBtnReiniciar = crearBoton('Reiniciar', 0.135, 0.062, false, () => {
    sonarClic();
    irAFase('listo');
  });
  hudBtnReiniciar.position.set(0.315, -0.034, 0.001);
  hud.add(hudBtnReiniciar);

  hud.position.set(0, -0.24, -0.78);
  hud.rotation.x = gr(-16);
  hud.visible = false;
  camara.add(hud);

  /* ----- Panel de inicio dentro del visor ----- */
  panelInicio = new THREE.Group();
  fondoInicio = crearPanel(1.75, 1.20, 620);
  panelInicio.add(fondoInicio);

  btnEmpezar = crearBoton('Empezar', 0.62, 0.17, true, () => {
    sonarClic();
    empezarPartida();
  });
  btnEmpezar.position.set(0, -0.44, 0.01);
  panelInicio.add(btnEmpezar);

  panelInicio.visible = false;
  escena.add(panelInicio);

  /* ----- Panel de final de partida ----- */
  panelFin = new THREE.Group();
  fondoFin = crearPanel(1.6, 1.05, 620);
  panelFin.add(fondoFin);

  btnOtra = crearBoton('Jugar otra vez', 0.78, 0.17, true, () => {
    sonarClic();
    empezarPartida();
  });
  btnOtra.position.set(0, -0.35, 0.01);
  panelFin.add(btnOtra);

  panelFin.visible = false;
  escena.add(panelFin);

  pintarPanelInicio();
}

function pintarPanelInicio() {
  const g = fondoInicio.userData.g, c = fondoInicio.userData.lienzo;
  fondoPanel(fondoInicio);
  const cx = c.width / 2;

  texto(g, 'Encuentra los Patos', cx, 108, { tam: 74, fuente: FUENTE_TITULO });
  texto(g, 'MongoDB', cx, 170, { tam: 26, color: COLOR.verde, peso: '600' });

  g.strokeStyle = COLOR.borde; g.lineWidth = 2;
  g.beginPath(); g.moveTo(cx - 350, 208); g.lineTo(cx + 350, 208); g.stroke();

  texto(g, 'Hay ' + CONFIG.totalPatos + ' patos escondidos a tu alrededor.', cx, 248,
        { tam: 34, color: '#C1C7C6' });
  if (CONFIG.tiempoLimite > 0) {
    texto(g, 'Tienes ' + formatearLimite(CONFIG.tiempoLimite), cx, 292,
          { tam: 30, color: COLOR.verde, peso: '600', fuente: FUENTE_CIFRAS });
  }

  const filas = [
    ['👉', 'Apunta con el indice: sale un rayo verde'],
    ['🤏', 'Junta indice y pulgar para atraparlo'],
    ['🔄', 'Gira la cabeza, la escena es mas ancha que tu vista'],
  ];
  filas.forEach((f, i) => {
    const y = 336 + i * 56;
    texto(g, f[0], cx - 340, y, { tam: 38, alinear: 'left' });
    texto(g, f[1], cx - 274, y, { tam: 29, alinear: 'left', color: '#C1C7C6' });
  });

  if (estado.nombre) {
    texto(g, 'Jugando como ' + estado.nombre, cx, 548, { tam: 26, color: COLOR.tenue });
  }
  fondoInicio.userData.tex.needsUpdate = true;
}

function pintarPanelFin() {
  const g = fondoFin.userData.g, c = fondoFin.userData.lienzo;
  fondoPanel(fondoFin);
  const cx = c.width / 2;

  if (estado.gano) {
    texto(g, '¡Los encontraste todos!', cx, 110, { tam: 62, fuente: FUENTE_TITULO });
    texto(g, formatearTiempo(estado.ultimoTiempo), cx, 240,
          { tam: 120, color: COLOR.verde, peso: '600', fuente: FUENTE_CIFRAS });
  } else {
    texto(g, 'Se acabo el tiempo', cx, 110, { tam: 62, fuente: FUENTE_TITULO });
    texto(g, estado.encontrados + ' / ' + CONFIG.totalPatos, cx, 240,
          { tam: 120, color: COLOR.ambar, peso: '600', fuente: FUENTE_CIFRAS });
    texto(g, estado.encontrados === 1 ? 'pato encontrado' : 'patos encontrados', cx, 302,
          { tam: 26, color: COLOR.tenue });
  }

  g.strokeStyle = COLOR.borde; g.lineWidth = 2;
  g.beginPath(); g.moveTo(cx - 300, 330); g.lineTo(cx + 300, 330); g.stroke();

  texto(g, estado.nombre || 'Anonimo', cx, 378, { tam: 34 });
  texto(g, estado.mensajeGuardado || (estado.gano ? 'Guardando tu tiempo...' : ''), cx, 430,
        { tam: 26, color: estado.gano && estado.mensajeGuardado ? COLOR.verde : COLOR.tenue });

  fondoFin.userData.tex.needsUpdate = true;
}

/* =============================================================
   7. MANOS, MANDOS Y PUNTERO DE RATON
   ============================================================= */
const punteros = [];   // { rayo, linea, mira, mano, esferas }

const NOMBRES_DEDOS = [
  'wrist',
  'thumb-metacarpal', 'thumb-phalanx-proximal', 'thumb-phalanx-distal', 'thumb-tip',
  'index-finger-metacarpal', 'index-finger-phalanx-proximal', 'index-finger-phalanx-intermediate',
  'index-finger-phalanx-distal', 'index-finger-tip',
  'middle-finger-metacarpal', 'middle-finger-phalanx-proximal', 'middle-finger-phalanx-intermediate',
  'middle-finger-phalanx-distal', 'middle-finger-tip',
  'ring-finger-metacarpal', 'ring-finger-phalanx-proximal', 'ring-finger-phalanx-intermediate',
  'ring-finger-phalanx-distal', 'ring-finger-tip',
  'pinky-finger-metacarpal', 'pinky-finger-phalanx-proximal', 'pinky-finger-phalanx-intermediate',
  'pinky-finger-phalanx-distal', 'pinky-finger-tip'
];

function crearPunteros() {
  const geoEsfera = new THREE.SphereGeometry(1, 10, 8);
  const matEsfera = new THREE.MeshBasicMaterial({
    color: COLOR.verde, transparent: true, opacity: 0.85, toneMapped: false
  });

  for (let i = 0; i < 2; i++) {
    const rayo = renderer.xr.getController(i);
    escena.add(rayo);

    // Linea del rayo
    const geoLinea = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)
    ]);
    const linea = new THREE.Line(geoLinea, new THREE.LineBasicMaterial({
      color: COLOR.verde, transparent: true, opacity: 0.55, toneMapped: false, depthTest: false
    }));
    linea.scale.z = CONFIG.largoRayo;
    linea.renderOrder = 30;
    rayo.add(linea);

    // Mira al final del rayo
    const mira = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 1, 24),
      new THREE.MeshBasicMaterial({
        color: COLOR.verde, transparent: true, opacity: 0.9,
        toneMapped: false, depthTest: false, side: THREE.DoubleSide
      })
    );
    mira.renderOrder = 31;
    mira.visible = false;
    escena.add(mira);

    // Mano (articulaciones)
    const mano = renderer.xr.getHand(i);
    escena.add(mano);
    const esferas = new THREE.InstancedMesh(geoEsfera, matEsfera, NOMBRES_DEDOS.length);
    esferas.frustumCulled = false;
    esferas.count = 0;
    mano.add(esferas);

    const p = { rayo, linea, mira, mano, esferas, pulsando: false, senalado: null };
    rayo.addEventListener('selectstart', () => { p.pulsando = true; alPulsar(p); });
    rayo.addEventListener('selectend',   () => { p.pulsando = false; });
    rayo.addEventListener('connected', (ev) => { p.fuente = ev.data; });
    rayo.addEventListener('disconnected', () => { p.fuente = null; p.mira.visible = false; });
    punteros.push(p);
  }
}

const _mMano = new THREE.Matrix4();
const _vMano = new THREE.Vector3();

function actualizarManos() {
  punteros.forEach(p => {
    const juntas = p.mano.joints;
    if (!juntas) { p.esferas.count = 0; return; }
    let n = 0;
    for (let i = 0; i < NOMBRES_DEDOS.length; i++) {
      const j = juntas[NOMBRES_DEDOS[i]];
      if (!j || !j.visible) continue;
      const r = j.jointRadius || 0.008;
      _mMano.copy(j.matrix);
      _mMano.scale(_vMano.set(r, r, r));
      p.esferas.setMatrixAt(n++, _mMano);
    }
    p.esferas.count = n;
    if (n > 0) p.esferas.instanceMatrix.needsUpdate = true;
  });
}

/* ---------- Que gana cuando el rayo cruza varias cosas ----------
   Los botones del marcador cuelgan de la camara, asi que siempre
   quedan MAS CERCA que cualquier pato. Si nos quedaramos con el
   impacto mas cercano, un boton taparia al pato que tuviera detras.
   Por eso el pato siempre tiene preferencia.                        */
function elegirGolpe(golpes) {
  if (!golpes || !golpes.length) return null;
  for (let i = 0; i < golpes.length; i++) {
    if (golpes[i].object.userData.pato) return golpes[i];
  }
  return golpes[0];
}

/* ---------- Raton / pantalla plana (para probar sin lentes) ---------- */
const raton = { x: 0, y: 0, activo: false, yaw: 0, pitch: 0, arrastrando: false, ux: 0, uy: 0, movio: 0 };

function conectarRaton() {
  const lienzo = $('#lienzo3d');
  lienzo.addEventListener('pointerdown', (e) => {
    if (renderer.xr.isPresenting) return;
    raton.arrastrando = true; raton.movio = 0;
    raton.ux = e.clientX; raton.uy = e.clientY;
    raton.x = (e.clientX / window.innerWidth) * 2 - 1;
    raton.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raton.activo = true;
    try { lienzo.setPointerCapture(e.pointerId); } catch (err) {}
  });
  lienzo.addEventListener('pointermove', (e) => {
    if (renderer.xr.isPresenting) return;
    raton.x = (e.clientX / window.innerWidth) * 2 - 1;
    raton.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raton.activo = true;
    if (raton.arrastrando) {
      const dx = e.clientX - raton.ux, dy = e.clientY - raton.uy;
      raton.movio += Math.abs(dx) + Math.abs(dy);
      raton.yaw   -= dx * 0.0035;
      raton.pitch = limitar(raton.pitch - dy * 0.0035, -1.1, 1.1);
      raton.ux = e.clientX; raton.uy = e.clientY;
    }
  });
  const soltar = (e) => {
    if (renderer.xr.isPresenting) return;
    if (!raton.arrastrando) return;
    raton.arrastrando = false;
    raton.x = (e.clientX / window.innerWidth) * 2 - 1;
    raton.y = -(e.clientY / window.innerHeight) * 2 + 1;
    if (raton.movio < 8) pulsarConRaton();
  };
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', () => { raton.arrastrando = false; });
}

function rayoDeRaton() {
  raycaster.setFromCamera({ x: raton.x, y: raton.y }, camara);
  return raycaster;
}

function pulsarConRaton() {
  const elegido = elegirGolpe(rayoDeRaton().intersectObjects(objetivos, false));
  if (elegido) resolverPulsacion(elegido.object);
}

/* =============================================================
   8. FLUJO DEL JUEGO
   ============================================================= */
function refrescarObjetivos() {
  objetivos.length = 0;
  if (estado.fase === 'jugando') {
    patos.forEach(p => { if (!p.atrapado) objetivos.push(p.golpe); });
    // Los botones solo cuentan cuando el menu de muñeca esta a la vista
    objetivos.push(hudBtnCentrar, hudBtnReiniciar);
  } else if (estado.fase === 'listo') {
    objetivos.push(btnEmpezar);
  } else if (estado.fase === 'fin') {
    objetivos.push(btnOtra);
  }
}

function irAFase(fase) {
  estado.fase = fase;

  panelInicio.visible  = (fase === 'listo');
  panelFin.visible     = (fase === 'fin');
  // El marcador 3D solo dentro del visor: en pantalla se usa la barra fija
  hud.visible = (fase === 'jugando' || fase === 'revelando') && renderer.xr.isPresenting;

  if (fase === 'listo')   { pintarPanelInicio(); colocarFrente(panelInicio, 1.9, -0.05); }
  if (fase === 'fin')     { colocarFrente(panelFin, 1.9, -0.05); }

  refrescarObjetivos();
}

function empezarPartida() {
  estado.encontrados = 0;
  estado.transcurrido = 0;
  estado.mensajeGuardado = '';
  estado.gano = false;
  estado.inicio = performance.now();
  EnVivo.iniciar(CONFIG.totalPatos, 'lentes');
  if (estado.nombre) EnVivo.nombre(estado.nombre);
  repartirPatos();
  apagarBrillo();
  estado.pendienteRecentrar = 1;
  irAFase('jugando');
}

/* Cuanto queda en el reloj (o cuanto lleva, si no hay limite) */
function tiempoMostrado() {
  if (CONFIG.tiempoLimite > 0) {
    return Math.max(0, CONFIG.tiempoLimite - estado.transcurrido);
  }
  return estado.transcurrido;
}

function colorDelReloj() {
  if (CONFIG.tiempoLimite <= 0) return COLOR.texto;
  const queda = tiempoMostrado();
  if (queda <= CONFIG.avisoRojo)  return '#FF6960';
  if (queda <= CONFIG.avisoAmbar) return COLOR.ambar;
  return COLOR.texto;
}

/* ---------- Se acabo el tiempo ----------
   El entorno se enciende de verde y los patos que faltaban aparecen
   sin camuflaje, para que el jugador vea donde estaban.              */
function seAcaboElTiempo() {
  if (estado.fase !== 'jugando') return;
  estado.transcurrido = CONFIG.tiempoLimite;
  estado.gano = false;
  sonarTiempoFuera();
  vibrar();

  // Los patos que quedan se muestran completos
  patos.forEach(p => {
    if (p.atrapado) return;
    const mat = p.arte.material;
    mat.blending = THREE.NormalBlending;
    mat.opacity = 1;
    mat.needsUpdate = true;
    p.arte.renderOrder = 12;              // siempre por encima del brillo

    // Circulo verde alrededor del pato que no encontraste
    const rInt = Math.max(p.ancho, p.alto) * 0.62;
    const anillo = new THREE.Mesh(
      new THREE.RingGeometry(rInt, rInt * 1.16, 48),
      new THREE.MeshBasicMaterial({
        color: 0x00ED64, side: THREE.DoubleSide, transparent: true,
        depthTest: false, depthWrite: false, toneMapped: false
      })
    );
    anillo.position.z = 0.02;
    anillo.renderOrder = 13;
    p.grupo.add(anillo);
    p.anillo = anillo;
    animaciones.push({
      t: 0, dur: CONFIG.segundosRevelado + 30,
      paso: (f, t) => {
        const k = 1 + 0.07 * Math.sin(t * Math.PI * 3);   // late suave
        anillo.scale.setScalar(k);
      }
    });
    const base = p.grupo.scale.x;
    animaciones.push({
      t: 0, dur: 0.5,
      paso: (f) => {
        const s = 1 + Math.sin(f * Math.PI) * 0.35;   // un latido y vuelve
        p.grupo.scale.setScalar(base * s);
      }
    });
  });

  // El entorno se tiñe de verde y late suave
  brilloVerde.visible = true;
  escena.background = new THREE.Color('#04281C');
  animaciones.push({
    t: 0, dur: CONFIG.segundosRevelado,
    // Se usa el tiempo real (segundos), no el avance: asi el destello
    // entra igual de rapido aunque se cambie segundosRevelado.
    paso: (f, t) => {
      const entrada = Math.min(1, t / 0.35);              // 0.35 s de subida
      const latido  = 0.78 + 0.22 * Math.sin(t * Math.PI * 2.4);
      brilloVerde.material.color.copy(BLANCO).lerp(VERDE_LUZ, entrada * latido);
    },
    // Al terminar el latido se queda en un verde fijo y tranquilo,
    // que acompaña al panel de resumen
    fin: () => { brilloVerde.material.color.copy(BLANCO).lerp(VERDE_LUZ, 0.85); }
  });

  irAFase('revelando');
  setTimeout(() => {
    if (estado.fase === 'revelando') terminarPartida(false);
  }, CONFIG.segundosRevelado * 1000);
}

function apagarBrillo() {
  if (!brilloVerde) return;
  brilloVerde.visible = false;
  brilloVerde.material.color.copy(BLANCO);
  escena.background = new THREE.Color(COLOR.azul);
}

function atrapar(pato) {
  if (pato.atrapado) return;
  pato.atrapado = true;
  estado.encontrados++;
  EnVivo.progreso(estado.encontrados);
  sonarCuack();
  vibrar();

  // El pato se revela, crece y se desvanece
  const mat = pato.arte.material;
  mat.blending = THREE.NormalBlending;
  mat.opacity = 1;
  mat.needsUpdate = true;

  const escala0 = pato.grupo.scale.x;
  animaciones.push({
    t: 0, dur: 0.75,
    paso: (f) => {
      pato.grupo.scale.setScalar(escala0 * (1 + 1.4 * f * f));
      mat.opacity = 1 - f;
    },
    fin: () => { pato.grupo.visible = false; }
  });

  chispas(pato.grupo.position, pato.ancho);
  refrescarObjetivos();

  if (estado.encontrados >= CONFIG.totalPatos) {
    estado.ultimoTiempo = Math.round(performance.now() - estado.inicio);
    estado.transcurrido = estado.ultimoTiempo;
    estado.gano = true;
    setTimeout(() => terminarPartida(true), 700);
  }
}

function terminarPartida(gano) {
  estado.gano = !!gano;
  EnVivo.terminar(gano);
  if (gano) {
    sonarFinal();
    estado.mensajeGuardado = '';
  } else {
    estado.mensajeGuardado = 'No se guarda: la partida no se completo';
  }
  pintarPanelFin();
  irAFase('fin');
  // Solo van al ranking las partidas completas: si no, los tiempos
  // no serian comparables entre si.
  if (gano) guardarPuntaje();
}

function vibrar() {
  punteros.forEach(p => {
    const f = p.fuente;
    if (f && f.gamepad && f.gamepad.hapticActuators && f.gamepad.hapticActuators[0]) {
      try { f.gamepad.hapticActuators[0].pulse(0.6, 60); } catch (e) {}
    }
  });
}

/* ---------- Chispas al atrapar ---------- */
const chispasActivas = [];
function chispas(posicion, tamano) {
  const n = 44;
  const pos = new Float32Array(n * 3);
  const vel = [];
  for (let i = 0; i < n; i++) {
    pos[i * 3] = posicion.x; pos[i * 3 + 1] = posicion.y; pos[i * 3 + 2] = posicion.z;
    const dir = new THREE.Vector3(aleatorio(-1, 1), aleatorio(-1, 1), aleatorio(-1, 1))
      .normalize().multiplyScalar(aleatorio(0.6, 2.4) * tamano);
    vel.push(dir);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const puntos = new THREE.Points(geo, new THREE.PointsMaterial({
    color: COLOR.verde, size: tamano * 0.18, transparent: true,
    opacity: 1, depthWrite: false, toneMapped: false
  }));
  puntos.frustumCulled = false;
  mundo.add(puntos);
  chispasActivas.push({ puntos, vel, geo, t: 0, dur: 0.9, base: posicion.clone() });
}

function animarChispas(dt) {
  for (let i = chispasActivas.length - 1; i >= 0; i--) {
    const c = chispasActivas[i];
    c.t += dt;
    const f = c.t / c.dur;
    if (f >= 1) {
      mundo.remove(c.puntos);
      c.geo.dispose(); c.puntos.material.dispose();
      chispasActivas.splice(i, 1);
      continue;
    }
    const arr = c.geo.attributes.position.array;
    for (let j = 0; j < c.vel.length; j++) {
      arr[j * 3]     = c.base.x + c.vel[j].x * f;
      arr[j * 3 + 1] = c.base.y + c.vel[j].y * f - 0.9 * f * f * 0.4;
      arr[j * 3 + 2] = c.base.z + c.vel[j].z * f;
    }
    c.geo.attributes.position.needsUpdate = true;
    c.puntos.material.opacity = 1 - f;
  }
}

/* ---------- Pulsacion generica (mano, mando o raton) ---------- */
function resolverPulsacion(objeto) {
  if (!objeto) return;
  if (objeto.userData.pato) { atrapar(objeto.userData.pato); return; }
  if (objeto.userData.esBoton && objeto.userData.alPulsar) { objeto.userData.alPulsar(); return; }
}

function alPulsar(p) {
  audio();                                   // desbloquea el sonido
  const elegido = elegirGolpe(rayoDesde(p).intersectObjects(objetivos, false));
  if (elegido) resolverPulsacion(elegido.object);
}

function rayoDesde(p) {
  _m4.identity().extractRotation(p.rayo.matrixWorld);
  raycaster.ray.origin.setFromMatrixPosition(p.rayo.matrixWorld);
  raycaster.ray.direction.set(0, 0, -1).applyMatrix4(_m4).normalize();
  raycaster.far = CONFIG.largoRayo;
  return raycaster;
}

/* ---------- Resaltado de lo que estas apuntando ---------- */
function actualizarSenalado() {
  const senalados = new Set();

  const revisar = (rc, punteroOpcional) => {
    const elegido = elegirGolpe(rc.intersectObjects(objetivos, false));
    if (punteroOpcional) {
      if (elegido) {
        const d = elegido.distance;
        punteroOpcional.linea.scale.z = d;
        punteroOpcional.mira.visible = true;
        punteroOpcional.mira.position.copy(elegido.point);
        punteroOpcional.mira.lookAt(rc.ray.origin);
        const s = limitar(d * 0.012, 0.008, 0.09);
        punteroOpcional.mira.scale.setScalar(s);
      } else {
        punteroOpcional.linea.scale.z = CONFIG.largoRayo;
        punteroOpcional.mira.visible = false;
      }
    }
    if (elegido) senalados.add(elegido.object);
  };

  if (renderer.xr.isPresenting) {
    punteros.forEach(p => {
      p.linea.visible = p.rayo.visible;
      if (!p.rayo.visible) { p.mira.visible = false; return; }
      revisar(rayoDesde(p), p);
    });
  } else if (raton.activo) {
    punteros.forEach(p => { p.linea.visible = false; p.mira.visible = false; });
    revisar(rayoDeRaton(), null);
  }

  // Botones: se agrandan
  [btnEmpezar, btnOtra, hudBtnCentrar, hudBtnReiniciar]
    .forEach(b => {
      if (!b) return;
      const activo = senalados.has(b);
      if (activo !== b.userData.senalado) { b.userData.senalado = activo; pintarBoton(b); }
    });
}

/* =============================================================
   9. RANKING Y GUARDADO
   ============================================================= */
function guardarPuntaje() {
  const cuerpo = {
    nombre: estado.nombre || 'Anonimo',
    milisegundos: estado.ultimoTiempo,
    patos: CONFIG.totalPatos
  };
  fetch('api.php?accion=guardar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo)
  })
    .then(r => r.json())
    .then(d => {
      estado.mensajeGuardado = d && d.ok
        ? 'Guardado - lugar #' + d.posicion + ' del ranking'
        : 'No se pudo guardar el tiempo';
      pintarPanelFin();
    })
    .catch(() => {
      estado.mensajeGuardado = 'Sin conexion: el tiempo no se guardo';
      pintarPanelFin();
    });
}

/* =============================================================
   10. RECENTRADO Y BUCLE
   ============================================================= */
function recentrar() {
  camara.getWorldPosition(_v3);
  camara.getWorldDirection(_v3b);
  _v3b.y = 0;
  if (_v3b.lengthSq() < 1e-6) _v3b.set(0, 0, -1);
  _v3b.normalize();
  mundo.position.copy(_v3);              // centro de la pantalla a la altura de los ojos
  mundo.rotation.y = Math.atan2(-_v3b.x, -_v3b.z);
  reubicarPaneles();
}

/* Vuelve a poner el panel visible justo enfrente del jugador */
function reubicarPaneles() {
  if (panelInicio && panelInicio.visible) colocarFrente(panelInicio, 1.9, -0.05);
  if (panelFin    && panelFin.visible)    colocarFrente(panelFin, 1.9, -0.05);
}

let ultimoCuadro = 0;
let elPatos2D = null, elTiempo2D = null;

/* Marcador de la barra fija (modo pantalla, sin lentes) */
function pintarHud2D() {
  if (!elPatos2D)  elPatos2D  = $('#hud2d-patos');
  if (!elTiempo2D) elTiempo2D = $('#hud2d-tiempo');
  if (!elPatos2D || !elTiempo2D) return;
  elPatos2D.textContent  = estado.encontrados + ' / ' + CONFIG.totalPatos;
  elTiempo2D.textContent = formatearTiempo(tiempoMostrado());
  elTiempo2D.style.color = colorDelReloj();
}

/* Avisa al panel que zona del panorama mira el jugador.
   (x, y, ancho, alto) son fracciones 0..1 del mapa; x da la vuelta
   completa cuando el arco es de 360 grados.                       */
const _qv = new THREE.Quaternion();
let ultimaVistaEnviada = 0;
function reportarVista(ahora) {
  if (ahora - ultimaVistaEnviada < 350 || !ALTO_PANTALLA) return;
  ultimaVistaEnviada = ahora;

  camara.getWorldDirection(_v3b);
  _v3b.applyQuaternion(_qv.copy(mundo.quaternion).invert());

  const arco = gr(CONFIG.arcoGrados);
  const dentro = renderer.xr.isPresenting;
  const hfov = dentro ? gr(100) : 2 * Math.atan(Math.tan(gr(camara.fov) / 2) * camara.aspect);
  const vfov = dentro ? gr(90)  : gr(camara.fov);

  let u = Math.atan2(_v3b.x, -_v3b.z) / arco + 0.5;
  const el = Math.asin(limitar(_v3b.y, -1, 1));
  const v = 0.5 - CONFIG.radio * Math.tan(el) / ALTO_PANTALLA;

  const w = Math.min(1, hfov / arco);
  const h = Math.min(1, 2 * CONFIG.radio * Math.tan(vfov / 2) / ALTO_PANTALLA);

  let x = u - w / 2;
  if (CONFIG.arcoGrados >= 360) x = ((x % 1) + 1) % 1;   // da la vuelta
  else x = limitar(x, 0, 1 - w);
  const y = limitar(v - h / 2, 0, 1 - h);

  EnVivo.vista(x, y, w, h);
}

function bucle(tiempo) {
  const ahora = tiempo || performance.now();
  const dt = Math.min(0.05, (ahora - ultimoCuadro) / 1000) || 0;
  ultimoCuadro = ahora;

  escena.updateMatrixWorld(true);

  if (estado.pendienteRecentrar > 0) {
    estado.pendienteRecentrar--;
    if (estado.pendienteRecentrar === 0) recentrar();
  }

  // Camara de escritorio (solo fuera del visor)
  if (!renderer.xr.isPresenting) {
    camara.position.set(0, 0, 0);
    camara.rotation.set(raton.pitch, raton.yaw, 0, 'YXZ');
  }

  if (estado.fase === 'jugando' || estado.fase === 'revelando') reportarVista(ahora);

  if (estado.fase === 'jugando') {
    estado.transcurrido = performance.now() - estado.inicio;
    if (CONFIG.tiempoLimite > 0 && estado.transcurrido >= CONFIG.tiempoLimite) {
      seAcaboElTiempo();
    }
  }

  if (estado.fase === 'jugando' || estado.fase === 'revelando') {
    if (ahora - ultimoHud > 90) {
      ultimoHud = ahora;
      if (renderer.xr.isPresenting) {
        const marcador = hud.children[0];
        if (marcador.userData.pintar) marcador.userData.pintar();
      } else {
        pintarHud2D();
      }
    }
  }

  actualizarManos();
  actualizarSenalado();
  animarChispas(dt);

  for (let i = animaciones.length - 1; i >= 0; i--) {
    const a = animaciones[i];
    a.t += dt;
    const f = limitar(a.t / a.dur, 0, 1);
    a.paso(f, a.t);            // f = avance 0..1, a.t = segundos reales
    if (f >= 1) { if (a.fin) a.fin(); animaciones.splice(i, 1); }
  }

  renderer.render(escena, camara);
}

/* =============================================================
   11. ENTRADA / SALIDA DE LA SESION VR
   ============================================================= */
function conectarSesion() {
  renderer.xr.addEventListener('sessionstart', () => {
    estado.enXR = true;
    $('#portada').style.display = 'none';
    $('#hud2d').hidden = true;
    $('#en-sesion').hidden = false;
    raton.activo = false;
    // Un par de cuadros de margen para que llegue la primera pose
    estado.pendienteRecentrar = 8;
    irAFase('listo');
  });

  renderer.xr.addEventListener('sessionend', () => {
    estado.enXR = false;
    $('#en-sesion').hidden = true;
    $('#portada').style.display = '';
    $('#hud2d').hidden = true;
    mundo.position.set(0, 0, 0);
    mundo.rotation.set(0, 0, 0);
    camara.position.set(0, 0, 0);
    raton.yaw = 0; raton.pitch = 0;
    empezarPartida();          // la vista plana vuelve a estar jugable
  });
}

async function entrarVR() {
  try {
    const sesion = await navigator.xr.requestSession('immersive-vr', {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking', 'layers']
    });
    await renderer.xr.setSession(sesion);
  } catch (e) {
    aviso('No se pudo abrir la sesion VR: ' + (e && e.message ? e.message : e), false);
  }
}

/* =============================================================
   12. PORTADA 2D
   ============================================================= */
function aviso(txt, ok) {
  const n = $('#nota-xr');
  n.textContent = txt;
  n.classList.toggle('ok', !!ok);
}

function conectarPortada() {
  const campo = $('#nombre-vr');
  const btn   = $('#btn-entrar');

  $('#txt-total').textContent = CONFIG.totalPatos;

  const etq = $('#hud2d-etq-tiempo');
  if (etq) etq.textContent = CONFIG.tiempoLimite > 0 ? 'Restante' : 'Tiempo';

  const lim = $('#txt-limite');
  if (lim) {
    lim.textContent = CONFIG.tiempoLimite > 0
      ? ' Tienes ' + formatearLimite(CONFIG.tiempoLimite) + ' para encontrarlos.'
      : '';
  }

  try {
    campo.value = localStorage.getItem('patos_nombre') || '';
  } catch (e) {}
  estado.nombre = campo.value.trim();

  campo.addEventListener('input', () => {
    estado.nombre = campo.value.trim();
    try { localStorage.setItem('patos_nombre', estado.nombre); } catch (e) {}
  });

  btn.addEventListener('click', () => {
    audio();
    entrarVR();
  });

  // Modo pantalla plana: sirve para probar sin lentes y para proyectar
  $('#btn-probar').addEventListener('click', () => {
    audio();
    $('#portada').style.display = 'none';
    $('#hud2d').hidden = false;
    empezarPartida();
  });
  $('#btn-menu').addEventListener('click', () => {
    $('#portada').style.display = '';
    $('#hud2d').hidden = true;
  });
  $('#btn-reiniciar-2d').addEventListener('click', () => {
    sonarClic();
    irAFase('listo');          // muestra las instrucciones otra vez
  });

  // Deteccion de WebXR
  if (!window.isSecureContext) {
    btn.textContent = 'Se necesita HTTPS';
    aviso('WebXR solo funciona en https:// o en http://localhost. Abre esta pagina por HTTPS desde los lentes (ver LEER-VR.md).', false);
    return;
  }
  if (!navigator.xr) {
    btn.textContent = 'Navegador sin WebXR';
    aviso('Este navegador no tiene WebXR. Abre esta misma direccion en el navegador de los Meta Quest. Mientras tanto puedes probar la escena con el raton: arrastra para mirar y haz clic en los patos.', false);
    return;
  }
  navigator.xr.isSessionSupported('immersive-vr').then(soportado => {
    if (soportado) {
      btn.disabled = false;
      btn.textContent = 'Entrar con los lentes';
      aviso('Ponte los Meta Quest y activa el seguimiento de manos en Ajustes > Movimiento.', true);
    } else {
      btn.textContent = 'Lentes no detectados';
      aviso('No se detecto un visor. Arrastra con el raton para mirar alrededor y haz clic en los patos para probar el juego.', false);
    }
  }).catch(() => {
    btn.textContent = 'Lentes no detectados';
    aviso('No se pudo consultar el visor.', false);
  });
}

/* =============================================================
   13. ARRANQUE
   ============================================================= */
function cargarImagen(src) {
  return new Promise((resolver, fallar) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolver(img);
    img.onerror = () => fallar(new Error('No se pudo cargar ' + src));
    img.src = src;
  });
}

function cargarTextura(src) {
  return new Promise((resolver, fallar) => {
    new THREE.TextureLoader().load(src, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = maxAniso;
      resolver(t);
    }, undefined, () => fallar(new Error('No se pudo cargar ' + src)));
  });
}

async function iniciar() {
  crearRenderer();
  crearPunteros();
  conectarRaton();
  conectarSesion();
  conectarPortada();
  precargarCuack();

  // Las fuentes de marca se usan dentro de los paneles dibujados en canvas:
  // hay que pedirlas explicitamente o el canvas usa la de reserva.
  if (document.fonts && document.fonts.load) {
    try {
      await Promise.all([
        document.fonts.load("400 40px 'Euclid Circular A'"),
        document.fonts.load("500 40px 'Euclid Circular A'"),
        document.fonts.load("600 40px 'Euclid Circular A'"),
        document.fonts.load("400 60px 'MongoDB Value Serif'"),
        document.fonts.load("600 40px 'Source Code Pro'")
      ]);
    } catch (e) {}
  }

  try {
    const [fondo, patoImg] = await Promise.all([
      cargarTextura(CONFIG.imagenFondo),
      cargarImagen(CONFIG.imagenPato)
    ]);
    texturaFondo = fondo;
    imagenPatoLimpia = patoImg;              // sin camuflaje, para el icono del marcador
    texturaPato  = prepararTexturaPato(patoImg);
    construirPantalla(fondo, fondo.image.width / fondo.image.height);
  } catch (e) {
    aviso('Error cargando las imagenes: ' + e.message, false);
    return;
  }

  construirInterfaz();
  // En la pantalla plana se puede jugar directo con el raton (para probar
  // sin lentes y para que el proyector muestre algo vivo).
  empezarPartida();

  window.addEventListener('resize', () => {
    if (renderer.xr.isPresenting) return;
    camara.aspect = window.innerWidth / window.innerHeight;
    camara.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight, false);
  });

  // Ventanilla de servicio: sirve para ajustar el juego desde la consola
  // del navegador sin tocar el archivo. Ejemplo, en el evento:
  //   PatosVR.CONFIG.tamanoMin = 2.5; PatosVR.CONFIG.tamanoMax = 4;
  //   PatosVR.nuevaPartida();
  window.PatosVR = {
    CONFIG, estado, patos,
    nuevaPartida: empezarPartida,
    recentrar,
    panel: (nombre) => irAFase(nombre),   // 'listo' | 'jugando' | 'fin'
    cuack: sonarCuack,
    sonidoListo: () => !!bufferCuack,
    // Solo en modo pantalla: gira la vista hasta encarar al pato indicado
    mirarPato: (i) => {
      const p = patos[i]; if (!p) return null;
      const q = p.grupo.position;
      raton.yaw   = Math.atan2(-q.x, -q.z);
      raton.pitch = Math.atan2(q.y, Math.hypot(q.x, q.z));
      raton.activo = true;
      return { yaw: raton.yaw, pitch: raton.pitch };
    },
    atrapar: (i) => atrapar(patos[i]),
    // Muestra los patos sin camuflaje, para revisar donde quedaron
    revelar: (si) => patos.forEach(p => {
      if (p.atrapado) return;
      p.arte.material.blending = (si === false) ? THREE.CustomBlending : THREE.NormalBlending;
      p.arte.material.opacity  = (si === false) ? CONFIG.camuflaje.opacidad : 1;
      p.arte.material.needsUpdate = true;
    })
  };

  renderer.setAnimationLoop(bucle);
}

if (typeof THREE === 'undefined') {
  document.getElementById('nota-xr').textContent =
    'No se cargo three.js (assets/js/vendor/three.min.js).';
} else {
  iniciar();
}

})();
