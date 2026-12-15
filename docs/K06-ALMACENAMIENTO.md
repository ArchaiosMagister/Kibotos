# K06a · Almacenamiento académico escalable

## Estado de la tanda

Implementación de la base de IndexedDB **en paralelo y no activada en el editor**. No se modifica la aplicación publicada ni se migra ningún dato privado del profesor. La interfaz todavía utiliza el adaptador localStorage anterior. No confundir la prueba de infraestructura con la migración de producción.

## Diseño

- Se preserva el esquema de intercambio kibotos/v1 y los documentos históricos de Griego I. El mapa reversible conserva identificadores, orden de las listas, campos opcionales, texto politónico literal, evidencias, copias A/B, fechas, glosas y campos adicionales.
- IndexedDB kibotos-workspace-v2 separa fichas, versiones, usos, colecciones, documentos PAU y examen activo. La cabecera guarda sólo el inventario ordenado, campos no particionados y revisión; no duplica el banco.
- Migración inicial en una transacción: validación, conservación del JSON antiguo literal con SHA-256, reconstrucción y cotejo antes del commit. Idempotente con la misma fuente; si la fuente cambia o hay un espacio preexistente diferente se detiene. localStorage no se elimina ni se sobrescribe. La copia de origen se puede recuperar y verificar; no hay rollback destructivo ni sincronización automática hacia una versión antigua.
- Cada guardado compara la revisión dentro de la transacción y escribe sólo los registros cambiados; otra pestaña con revisión desactualizada no puede pisar el guardado. Un guardado sin cambios no genera revisión. Se conservan las validaciones del dominio.
- Índices por autor, obra, procedencia, dificultad, región, año, convocatoria y conceptos gramaticales. Las etiquetas pendientes tienen índice separado. Paginación por cursor, intersección de filtros y revisión asociada a la página. Orden estable por clave dentro del índice; no representa todavía el orden editorial de la interfaz.
- La primera API de compatibilidad aún reconstruye una instantánea completa para lectura/editor y compara proyecciones en memoria. No es una certificación de rendimiento con todas las anotaciones. Los análisis grandes y diarios de cuadernos siguen en sus IndexedDB independientes.

## Pruebas y requisitos de corte

Pruebas unitarias de proyección exacta, inventarios anómalos y escrituras diferenciales. Playwright Chromium/WebKit: migración, fuente divergente, conflicto entre manejadores, recuperación exacta, paginación y banco sintético de 3.000 fichas (más de 5 MiB). La prueba de volumen no representa un corpus filológicamente revisado.

K06b debe conectar el editor con escrituras asíncronas serializadas, bloqueo seguro, protección de intentos fallidos y navegación, comprobar la huella de localStorage al cortar y detectar versiones antiguas que lo hayan modificado. No mantener dos fuentes activas ni reescribir todo el banco en localStorage. Adaptar todas las copias, restauraciones, historial y pruebas de actualización; verificar migración, reapertura offline y recuperación limpia antes de quitar el camino antiguo. Después: consulta paginada real, copias parciales, importación Word, Dropbox y pruebas físicas. El archivo PAU histórico permanece aplazado por decisión docente.
