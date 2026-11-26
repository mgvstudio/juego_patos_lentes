/* =============================================================
   En vivo - avisa al panel (panel.php) quien esta jugando.
   -------------------------------------------------------------
   Cada partida tiene un id propio y manda un "latido" al servidor
   cada 2 segundos y en cada cambio (pato encontrado, fin).
   Si falla la red, el juego ni se entera.

     EnVivo.iniciar(total, modo)   al empezar una partida
     EnVivo.progreso(encontrados)  al atrapar un pato
     EnVivo.terminar(gano)         al acabar la partida
     EnVivo.nombre(nombre)         cuando el jugador escribe su nombre
     EnVivo.vista(x, y, w, h)      zona del mapa que mira (fracciones 0..1)
   ============================================================= */
const EnVivo = (function () {
  const INTERVALO = 2000;
  let vistaActual = null; // [x, y, ancho, alto] que mira el jugador
  let s = null;          // sesion actual
  let reloj = null;

  function nuevoId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function cuerpo() {
    return JSON.stringify({
      sid: s.sid, nombre: s.nombre, modo: s.modo,
      encontrados: s.encontrados, total: s.total, estado: s.estado,
      vista: vistaActual
    });
  }

  function enviar() {
    if (!s) return;
    try {
      fetch('api.php?accion=latido', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: cuerpo(),
        keepalive: true
      }).catch(() => {});
    } catch (e) { /* sin red: se ignora */ }
  }

  function parar() {
    clearInterval(reloj);
    reloj = null;
  }

  function iniciar(total, modo) {
    // Si habia una partida abierta, se cierra como abandonada
    if (s && s.estado === 'jugando') { s.estado = 'abandonado'; enviar(); }
    parar();
    s = { sid: nuevoId(), nombre: (s && s.nombre) || '', modo: modo || 'pantalla',
          encontrados: 0, total: total, estado: 'jugando' };
    enviar();
    reloj = setInterval(enviar, INTERVALO);
  }

  function progreso(n) {
    if (!s) return;
    s.encontrados = n;
    enviar();
  }

  function terminar(gano) {
    if (!s || s.estado !== 'jugando') return;
    s.estado = gano ? 'ganado' : 'perdido';
    parar();
    enviar();
  }

  function nombre(n) {
    if (!s) return;
    s.nombre = String(n || '').slice(0, 40);
    // El servidor conserva el estado final; solo actualiza el nombre
    enviar();
  }

  // Si cierran la pestana a media partida, el panel lo ve al instante
  window.addEventListener('pagehide', () => {
    if (!s || s.estado !== 'jugando') return;
    s.estado = 'abandonado';
    try {
      navigator.sendBeacon('api.php?accion=latido',
        new Blob([cuerpo()], { type: 'application/json' }));
    } catch (e) { /* nada */ }
  });

  // Zona del mapa que se ve ahora (fracciones 0..1). Se envia en el
  // siguiente latido, asi no se satura el servidor al mover la vista.
  function vista(x, y, w, h) {
    vistaActual = [x, y, w, h];
  }

  return { iniciar, progreso, terminar, nombre, vista };
})();
