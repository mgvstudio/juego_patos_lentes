<?php
/**
 * Encuentra los patos - VERSION LENTES (Meta Quest, manos)
 * -----------------------------------------------------------------
 * Misma base de datos y mismo api.php que la version de tableta.
 * La version 2D sigue viva e intacta en index.php.
 *
 * IMPORTANTE: WebXR solo funciona en un contexto seguro.
 *   - https://...            -> OK
 *   - http://localhost       -> OK
 *   - http://192.168.x.x     -> NO (ver LEER-VR.md)
 */
$version = '3.8.6';
?>
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#001E2B">
<title>Encuentra los Patos VR | MongoDB</title>
<link rel="icon" type="image/svg+xml" href="assets/img/mongodb-hoja-verde.svg">
<link rel="stylesheet" href="assets/css/marca.css?v=<?= $version ?>">
<link rel="stylesheet" href="assets/css/vr.css?v=<?= $version ?>">
</head>
<body>

<!-- Lienzo 3D: se ve en la pantalla antes de entrar y sirve de vista previa -->
<canvas id="lienzo3d"></canvas>

<!-- ===== Portada 2D (fuera del visor) ===== -->
<div id="portada">
  <div class="tarjeta-vr">
    <img class="logo-vr" src="assets/img/mongodb-lockup-blanco.svg" alt="MongoDB">
    <h1>Encuentra los Patos <span class="etiqueta-vr">VR</span></h1>
    <p class="entrada-vr">
      Ponte los lentes y busca los <strong id="txt-total">5</strong> patos escondidos
      en la escena curva que te rodea.
      <strong id="txt-limite"></strong>
    </p>

    <label class="campo" for="nombre-vr">Tu nombre</label>
    <input type="text" id="nombre-vr" maxlength="40" placeholder="Escribe tu nombre" autocomplete="off">

    <button type="button" class="btn-vr" id="btn-entrar" disabled>Buscando lentes…</button>

    <p class="nota" id="nota-xr"></p>

    <div class="instrucciones">
      <div class="instr"><span class="ico">👉</span><span>Apunta con el <strong>índice</strong>: sale un rayo verde.</span></div>
      <div class="instr"><span class="ico">🤏</span><span>Junta <strong>índice y pulgar</strong> para atrapar el pato.</span></div>
      <div class="instr"><span class="ico">🔄</span><span>Gira la cabeza: la escena es más ancha que tu vista.</span></div>
    </div>

    <div class="pie-vr">
      <button type="button" class="enlace-vr" id="btn-probar">Probar en pantalla</button>
      <a class="enlace-vr" href="index.php">Versión tableta</a>
    </div>
  </div>
</div>

<!-- ===== Barra fija de abajo (solo en modo pantalla, sin lentes) ===== -->
<div id="hud2d" hidden>
  <button type="button" class="hud2d-btn" id="btn-menu">Menú</button>

  <img class="hud2d-pato" src="pato.png" alt="">

  <div class="hud2d-bloque">
    <span class="hud2d-etq">Patos</span>
    <span class="hud2d-val verde" id="hud2d-patos">0 / 5</span>
  </div>

  <div class="hud2d-sep"></div>

  <div class="hud2d-bloque">
    <span class="hud2d-etq" id="hud2d-etq-tiempo">Restante</span>
    <span class="hud2d-val" id="hud2d-tiempo">00:00.0</span>
  </div>

  <button type="button" class="hud2d-btn" id="btn-reiniciar-2d">Reiniciar</button>
</div>

<!-- Aviso mientras la sesion esta activa -->
<div id="en-sesion" hidden>
  <img class="logo-vr" src="assets/img/mongodb-lockup-blanco.svg" alt="MongoDB">
  <p>Partida en curso dentro de los lentes…</p>
</div>

<script src="assets/js/vendor/three.min.js?v=<?= $version ?>"></script>
<script src="assets/js/en-vivo.js?v=<?= $version ?>"></script>
<script src="assets/js/vr-game.js?v=<?= $version ?>"></script>
</body>
</html>
