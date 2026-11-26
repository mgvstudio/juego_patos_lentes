<?php
/**
 * Panel en vivo: quien esta jugando ahora y cuantos patos lleva cada quien.
 * Se abre en cualquier pantalla (proyector, laptop, celular) y se actualiza solo.
 */
$version = '1.0.0';
?>
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#001E2B">
<title>Panel en vivo | Encuentra los Patos</title>
<link rel="icon" type="image/svg+xml" href="assets/img/mongodb-hoja-verde.svg">
<link rel="stylesheet" href="assets/css/marca.css?v=<?= $version ?>">
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; padding: clamp(16px, 3vw, 40px);
    background: var(--fondo-app); color: var(--texto-claro);
    font-family: var(--fuente-ui);
  }
  header { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; margin-bottom: 28px; }
  header img { height: 34px; }
  h1 { font-family: var(--fuente-titulo); font-weight: 400; font-size: clamp(26px, 3.4vw, 44px); margin: 0; }
  .estado-con { margin-left: auto; display: flex; align-items: center; gap: 8px; color: var(--texto-suave); font-size: 14px; }
  .punto { width: 10px; height: 10px; border-radius: 50%; background: var(--rojo); }
  .punto.ok { background: var(--verde-base); animation: latir 1.6s infinite; }
  @keyframes latir { 50% { box-shadow: 0 0 0 7px rgba(0,237,100,0); } 0% { box-shadow: 0 0 0 0 rgba(0,237,100,.5); } }

  .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 16px; margin-bottom: 28px; }
  .kpi { background: var(--fondo-tarjeta); border: 1px solid var(--azul-borde); border-radius: 20px; padding: 18px 22px; }
  .kpi small { display: block; color: var(--texto-suave); font-size: 14px; margin-bottom: 6px; }
  .kpi b { font-family: var(--fuente-cifras); font-size: clamp(34px, 4.4vw, 56px); font-weight: 600; color: var(--verde-base); line-height: 1; }

  h2 { font-size: 18px; font-weight: 500; margin: 0 0 14px; color: var(--texto-suave); }
  .jugadores { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 16px; margin-bottom: 32px; }
  .jugador { background: var(--fondo-tarjeta); border: 1px solid var(--azul-borde); border-radius: 20px; padding: 18px 20px; }
  .jugador.completo { border-color: var(--verde-base); }
  .fila { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
  .nombre { font-size: 22px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .modo { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: var(--verde-claro);
          border: 1px solid var(--azul-borde); border-radius: 999px; padding: 2px 10px; white-space: nowrap; }
  .patos { display: flex; gap: 8px; margin: 14px 0 10px; }
  .patos span { flex: 1; height: 12px; border-radius: 6px; background: var(--azul-borde); transition: background .4s; }
  .patos span.ok { background: var(--verde-base); }
  .datos { display: flex; justify-content: space-between; color: var(--texto-suave); font-size: 15px; }
  .datos b { color: var(--texto-claro); font-family: var(--fuente-cifras); font-weight: 600; }
  .mapa { position: relative; overflow: hidden; border-radius: 12px; margin-top: 14px;
          background-color: var(--azul-borde); background-size: 100% 100%; }
  .mapa i { position: absolute; border: 2px solid var(--verde-base); border-radius: 4px;
            box-shadow: 0 0 0 999px rgba(0, 20, 30, .62); transition: left .5s linear, top .5s linear, width .5s linear, height .5s linear; }
  .ve { margin-top: 12px; display: flex; align-items: center; gap: 12px; }
  .ve small { color: var(--texto-suave); font-size: 13px; line-height: 1.3; }
  .ve .recorte { height: 150px; max-width: 65%; border-radius: 10px; border: 1px solid var(--azul-borde);
                 background-color: var(--azul-borde); flex: none; }
  .vacio { color: var(--texto-suave); padding: 26px; border: 1px dashed var(--azul-borde); border-radius: 20px; text-align: center; grid-column: 1 / -1; }

  table { width: 100%; border-collapse: collapse; background: var(--fondo-tarjeta); border-radius: 20px; overflow: hidden; }
  th, td { padding: 12px 16px; text-align: left; font-size: 15px; }
  th { color: var(--texto-suave); font-weight: 500; border-bottom: 1px solid var(--azul-borde); }
  td { border-bottom: 1px solid var(--azul-borde); }
  tr:last-child td { border-bottom: 0; }
  .num { font-family: var(--fuente-cifras); }
  .tag { padding: 2px 10px; border-radius: 999px; font-size: 12px; }
  .tag.ganado { background: rgba(0,237,100,.16); color: var(--verde-base); }
  .tag.perdido, .tag.abandonado { background: rgba(255,105,96,.14); color: var(--rojo); }
  .tabla-caja { overflow-x: auto; }
</style>
</head>
<body>

<header>
  <img src="assets/img/mongodb-lockup-blanco.svg" alt="MongoDB">
  <h1>Patos en vivo</h1>
  <div class="estado-con"><span class="punto" id="punto"></span><span id="txt-con">Conectando…</span></div>
</header>

<section class="kpis">
  <div class="kpi"><small>Jugando ahora</small><b id="k-vivos">0</b></div>
  <div class="kpi"><small>Patos encontrados (en juego)</small><b id="k-patos-vivos">0</b></div>
  <div class="kpi"><small>Partidas hoy</small><b id="k-partidas">0</b></div>
  <div class="kpi"><small>Patos encontrados hoy</small><b id="k-patos-hoy">0</b></div>
  <div class="kpi"><small>Completaron hoy</small><b id="k-ganadas">0</b></div>
</section>

<h2>Jugadores en partida</h2>
<section class="jugadores" id="jugadores"><div class="vacio">Cargando…</div></section>

<h2>Partidas recientes</h2>
<div class="tabla-caja">
  <table>
    <thead><tr><th>Jugador</th><th>Modo</th><th>Patos</th><th>Tiempo</th><th>Resultado</th><th>Hace</th></tr></thead>
    <tbody id="recientes"></tbody>
  </table>
</div>

<script>
const $ = (id) => document.getElementById(id);
const MODOS = { pantalla: 'Pantalla', tableta: 'Tableta', lentes: 'Lentes VR' };

const esc = (t) => String(t).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function tiempo(seg) {
  seg = Math.max(0, Number(seg) || 0);
  return String(Math.floor(seg / 60)).padStart(2, '0') + ':' + String(seg % 60).padStart(2, '0');
}

function hace(seg) {
  seg = Number(seg) || 0;
  if (seg < 60) return 'hace ' + seg + ' s';
  if (seg < 3600) return 'hace ' + Math.floor(seg / 60) + ' min';
  return 'hace ' + Math.floor(seg / 3600) + ' h';
}

function pintarPatos(enc, total) {
  let h = '';
  for (let i = 0; i < total; i++) h += '<span class="' + (i < enc ? 'ok' : '') + '"></span>';
  return h;
}

// Mapa que usa cada modo (mismas imagenes que CONFIG.imagenFondo de cada juego)
const MAPAS = {
  lentes:   { img: 'mundo3.jpg',      ar: 8640 / 2880, vuelta: true  },
  pantalla: { img: 'background6.jpg', ar: 2750 / 1536, vuelta: false },
  tableta:  { img: 'background6.jpg', ar: 2750 / 1536, vuelta: false }
};
const tarjetas = new Map();   // sid -> elementos de la tarjeta

function crearTarjeta(v) {
  const el = document.createElement('article');
  el.className = 'jugador';
  el.innerHTML =
    '<div class="fila"><span class="nombre"></span><span class="modo"></span></div>' +
    '<div class="patos"></div>' +
    '<div class="datos"><span></span><span></span></div>' +
    '<div class="mapa"></div>' +
    '<div class="ve"><div class="recorte"></div><small>Lo que esta viendo ahora</small></div>';
  const t = {
    el, nombre: el.querySelector('.nombre'), modo: el.querySelector('.modo'),
    patos: el.querySelector('.patos'), datosA: el.querySelector('.datos span:first-child'),
    datosB: el.querySelector('.datos span:last-child'),
    mapa: el.querySelector('.mapa'), recorte: el.querySelector('.recorte'),
    rects: [], totalPatos: -1, modoActual: ''
  };
  return t;
}

function pintarVista(t, v) {
  const m = MAPAS[v.modo] || MAPAS.pantalla;
  const p = (v.vista || '').split(',').map(Number);
  const hay = p.length === 4 && p.every((n) => !isNaN(n));

  if (t.modoActual !== v.modo) {
    t.modoActual = v.modo;
    t.mapa.style.aspectRatio = String(m.ar);
    t.mapa.style.backgroundImage = 'url("' + m.img + '")';
    t.recorte.style.backgroundImage = 'url("' + m.img + '")';
    t.recorte.style.backgroundRepeat = m.vuelta ? 'repeat-x' : 'no-repeat';
  }
  t.el.querySelector('.ve').style.display = t.mapa.style.display = hay ? '' : 'none';
  if (!hay) return;

  const [x, y, w, h] = p;

  // Minimapa: marco de la zona (dos marcos si cruza el borde del panorama)
  const marcos = [[x, w]];
  if (m.vuelta && x + w > 1) marcos.splice(0, 1, [x, 1 - x], [0, x + w - 1]);
  while (t.rects.length < marcos.length) {
    const i = document.createElement('i');
    t.mapa.appendChild(i);
    t.rects.push(i);
  }
  t.rects.forEach((i, n) => {
    i.style.display = marcos[n] ? '' : 'none';
    if (!marcos[n]) return;
    i.style.left = marcos[n][0] * 100 + '%';
    i.style.width = marcos[n][1] * 100 + '%';
    i.style.top = y * 100 + '%';
    i.style.height = h * 100 + '%';
  });

  // Recorte: la porcion exacta del mapa que tiene delante
  t.recorte.style.aspectRatio = String((w / h) * m.ar);
  t.recorte.style.backgroundSize = (100 / w) + '% ' + (100 / h) + '%';
  t.recorte.style.backgroundPosition =
    (w >= 0.999 ? 0 : x / (1 - w) * 100) + '% ' + (h >= 0.999 ? 0 : y / (1 - h) * 100) + '%';
}

function pintar(d) {
  const vivos = d.vivos;
  $('k-vivos').textContent = vivos.length;
  $('k-patos-vivos').textContent = vivos.reduce((a, v) => a + Number(v.encontrados), 0);
  $('k-partidas').textContent = d.hoy.partidas;
  $('k-patos-hoy').textContent = d.hoy.patos;
  $('k-ganadas').textContent = d.hoy.ganadas;

  const caja = $('jugadores');
  const vacio = caja.querySelector('.vacio');
  if (vacio) vacio.remove();

  const vistos = new Set();
  vivos.forEach((v, i) => {
    vistos.add(v.sid);
    let t = tarjetas.get(v.sid);
    if (!t) { t = crearTarjeta(v); tarjetas.set(v.sid, t); caja.appendChild(t.el); }

    const enc = Number(v.encontrados), total = Number(v.total);
    t.el.classList.toggle('completo', enc >= total);
    t.nombre.textContent = v.nombre || 'Jugador ' + (i + 1);
    t.modo.textContent = MODOS[v.modo] || v.modo;
    if (t.totalPatos !== total) { t.patos.innerHTML = pintarPatos(0, total); t.totalPatos = total; }
    [...t.patos.children].forEach((sp, n) => sp.classList.toggle('ok', n < enc));
    t.datosA.innerHTML = '<b>' + enc + '</b> de ' + total + ' patos';
    t.datosB.innerHTML = '<b>' + tiempo(v.segundos) + '</b>';
    pintarVista(t, v);
  });

  tarjetas.forEach((t, sid) => {
    if (!vistos.has(sid)) { t.el.remove(); tarjetas.delete(sid); }
  });
  if (!vivos.length && !caja.querySelector('.vacio')) {
    caja.innerHTML = '<div class="vacio">Nadie esta jugando en este momento.</div>';
  }

  $('recientes').innerHTML = d.recientes.length
    ? d.recientes.map((r) => {
        const etiqueta = { ganado: 'Los encontro todos', perdido: 'Se acabo el tiempo' }[r.estado] || 'No termino';
        const clase = r.estado === 'ganado' ? 'ganado' : (r.estado === 'perdido' ? 'perdido' : 'abandonado');
        return '<tr><td>' + esc(r.nombre || 'Anonimo') + '</td><td>' + esc(MODOS[r.modo] || r.modo) + '</td>' +
          '<td class="num">' + r.encontrados + ' / ' + r.total + '</td>' +
          '<td class="num">' + tiempo(r.segundos) + '</td>' +
          '<td><span class="tag ' + clase + '">' + etiqueta + '</span></td>' +
          '<td>' + hace(r.hace) + '</td></tr>';
      }).join('')
    : '<tr><td colspan="6" style="color:var(--texto-suave)">Aun no hay partidas.</td></tr>';
}

function conexion(ok) {
  $('punto').className = 'punto' + (ok ? ' ok' : '');
  $('txt-con').textContent = ok ? 'En vivo' : 'Sin conexion, reintentando…';
}

async function actualizar() {
  try {
    const res = await fetch('api.php?accion=panel', { cache: 'no-store' });
    const d = await res.json();
    if (!d.ok) throw new Error(d.error);
    pintar(d);
    conexion(true);
  } catch (e) {
    conexion(false);
  }
}

actualizar();
setInterval(actualizar, 1500);
</script>
</body>
</html>
