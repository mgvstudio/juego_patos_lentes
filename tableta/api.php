<?php
/**
 * API del juego.
 *   GET  api.php?accion=ranking&limite=10   -> mejores tiempos
 *   POST api.php?accion=guardar  {nombre, milisegundos, patos}
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

require __DIR__ . '/db.php';

function responder(array $datos, int $codigo = 200): void
{
    http_response_code($codigo);
    echo json_encode($datos, JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $accion = $_GET['accion'] ?? 'ranking';

    if ($accion === 'ranking') {
        $limite = (int)($_GET['limite'] ?? 10);
        $limite = max(1, min(50, $limite));

        $sql = "SELECT nombre, milisegundos, creado_en
                FROM puntajes
                ORDER BY milisegundos ASC, creado_en ASC
                LIMIT $limite";
        $filas = db()->query($sql)->fetchAll();

        responder(['ok' => true, 'ranking' => $filas]);
    }

    if ($accion === 'guardar') {
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            responder(['ok' => false, 'error' => 'Metodo no permitido'], 405);
        }

        $cuerpo = json_decode(file_get_contents('php://input') ?: '[]', true);
        if (!is_array($cuerpo)) {
            $cuerpo = $_POST;
        }

        $nombre = trim((string)($cuerpo['nombre'] ?? ''));
        $nombre = preg_replace('/\s+/u', ' ', $nombre);
        if ($nombre === '') {
            $nombre = 'Anonimo';
        }
        if (function_exists('mb_substr')) {
            $nombre = mb_substr($nombre, 0, 40);
        } else {
            $nombre = substr($nombre, 0, 40);
        }

        $ms = (int)($cuerpo['milisegundos'] ?? 0);
        if ($ms <= 0 || $ms > 36000000) { // maximo 10 horas
            responder(['ok' => false, 'error' => 'Tiempo invalido'], 422);
        }

        $patos = (int)($cuerpo['patos'] ?? 5);
        $patos = max(1, min(255, $patos));

        $stmt = db()->prepare(
            'INSERT INTO puntajes (nombre, milisegundos, patos) VALUES (?, ?, ?)'
        );
        $stmt->execute([$nombre, $ms, $patos]);

        $id = (int)db()->lastInsertId();

        // Posicion dentro del ranking global.
        $pos = db()->prepare(
            'SELECT COUNT(*) + 1 FROM puntajes WHERE milisegundos < ?'
        );
        $pos->execute([$ms]);

        responder([
            'ok'       => true,
            'id'       => $id,
            'posicion' => (int)$pos->fetchColumn(),
        ]);
    }

    if ($accion === 'latido') {
        $c = json_decode(file_get_contents('php://input') ?: '[]', true);
        if (!is_array($c)) {
            $c = $_POST;
        }

        $sid = substr(preg_replace('/[^A-Za-z0-9_-]/', '', (string)($c['sid'] ?? '')), 0, 40);
        if ($sid === '') {
            responder(['ok' => false, 'error' => 'Falta sid'], 422);
        }

        $nombre = trim((string)($c['nombre'] ?? ''));
        $nombre = function_exists('mb_substr') ? mb_substr($nombre, 0, 40) : substr($nombre, 0, 40);

        $modo = (string)($c['modo'] ?? 'pantalla');
        if (!in_array($modo, ['pantalla', 'tableta', 'lentes'], true)) {
            $modo = 'pantalla';
        }

        $estadoSes = (string)($c['estado'] ?? 'jugando');
        if (!in_array($estadoSes, ['jugando', 'ganado', 'perdido', 'abandonado'], true)) {
            $estadoSes = 'jugando';
        }

        $total = max(1, min(255, (int)($c['total'] ?? 5)));
        $enc   = max(0, min($total, (int)($c['encontrados'] ?? 0)));

        // Zona que mira el jugador: [x, y, ancho, alto] como fraccion 0..1 del mapa
        $vista = '';
        if (isset($c['vista']) && is_array($c['vista']) && count($c['vista']) === 4) {
            $n = array_map(function ($v) { return max(0.0, min(1.0, (float)$v)); }, array_values($c['vista']));
            $vista = sprintf('%.3f,%.3f,%.3f,%.3f', $n[0], $n[1], $n[2], $n[3]);
        }

        // Una sesion ya cerrada no vuelve a "jugando" por un latido tardio.
        $stmt = db()->prepare(
            "INSERT INTO sesiones (sid, nombre, modo, encontrados, total, estado, vista)
             VALUES (?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               nombre = IF(VALUES(nombre) <> '', VALUES(nombre), nombre),
               encontrados = GREATEST(encontrados, VALUES(encontrados)),
               total = VALUES(total),
               vista = IF(VALUES(vista) <> '', VALUES(vista), vista),
               estado = IF(estado = 'jugando', VALUES(estado), estado),
               actualizado_en = NOW()"
        );
        $stmt->execute([$sid, $nombre, $modo, $enc, $total, $estadoSes, $vista]);

        // Limpieza ocasional de sesiones viejas
        if (mt_rand(1, 50) === 1) {
            db()->exec("DELETE FROM sesiones WHERE actualizado_en < NOW() - INTERVAL 3 DAY");
        }

        responder(['ok' => true]);
    }

    if ($accion === 'panel') {
        $vivos = db()->query(
            "SELECT sid, nombre, modo, encontrados, total, vista,
                    TIMESTAMPDIFF(SECOND, inicio, NOW()) AS segundos
             FROM sesiones
             WHERE estado = 'jugando' AND actualizado_en > NOW() - INTERVAL 20 SECOND
             ORDER BY encontrados DESC, inicio ASC"
        )->fetchAll();

        $recientes = db()->query(
            "SELECT nombre, modo, encontrados, total, estado,
                    TIMESTAMPDIFF(SECOND, inicio, actualizado_en) AS segundos,
                    TIMESTAMPDIFF(SECOND, actualizado_en, NOW()) AS hace
             FROM sesiones
             WHERE estado <> 'jugando' OR actualizado_en <= NOW() - INTERVAL 20 SECOND
             ORDER BY actualizado_en DESC
             LIMIT 12"
        )->fetchAll();

        $hoy = db()->query(
            "SELECT COUNT(*) AS partidas,
                    COALESCE(SUM(encontrados), 0) AS patos,
                    COALESCE(SUM(estado = 'ganado'), 0) AS ganadas
             FROM sesiones
             WHERE DATE(inicio) = CURDATE()"
        )->fetch();

        responder(['ok' => true, 'vivos' => $vivos, 'recientes' => $recientes, 'hoy' => $hoy]);
    }

    responder(['ok' => false, 'error' => 'Accion desconocida'], 400);
} catch (Throwable $e) {
    responder(['ok' => false, 'error' => 'Error del servidor: ' . $e->getMessage()], 500);
}
