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

## K06b-pre · Autoridad y cola de escritura (sin conexión al DOM)

Se añade el protocolo de corte separado del editor. Conserva el mismo Web Lock de la versión antigua como requisito del llamante, no adquiere un segundo bloqueo. Un marcador pequeño de autoridad sólo se escribe tras verificar IndexedDB y el JSON antiguo; si hay marcador pero falta IndexedDB, se bloquea la inicialización, nunca se vuelve silenciosamente a un banco antiguo o vacío. Una interrupción al escribir el marcador se reintenta sin reemplazar el espacio. El JSON original permanece intacto. Antes de guardar se debe verificar permiso de edición, marcador y ausencia de modificaciones de localStorage.

La cola serializa escrituras asíncronas y agrupa cambios posteriores mientras hay una transacción en curso. Distingue estado deseado y confirmado. Un fallo preserva la última instantánea válida intentada y bloquea los siguientes guardados; no se reintenta ni se cambia de backend automáticamente. Pruebas deterministas de interrupción, conflicto, pérdida de IndexedDB y escrituras concurrentes/rápidas. No se ha conectado aún a la UI, que requiere avisos de guardado pendiente, espera expresa antes de copias/exportaciones, guardia de recarga y recuperación, y reutilizar el bloqueo existente. No se migra el espacio real en esta tanda.

## K06b-ui · Integración en modo de desarrollo

Se conecta Banco, Dokimastes, Historial, importación/exportación JSON y ZIP académico al adaptador común. La rama permite activar IndexedDB con el parámetro de desarrollo `?storage=idb`. Tras la migración el marcador de autoridad obliga a usar IndexedDB también sin parámetro; no se permite volver al JSON de origen. Se conserva el mismo Web Lock y se notifican revisiones entre pestañas; el antiguo archivo sólo sirve para recuperación. El estado pendiente se distingue del guardado confirmado, las exportaciones esperan la transacción, las copias conjuntas se anclan a una revisión verificada y se bloquea actualización/recarga cuando hay cambios pendientes. En caso de divergencia se puede descargar el banco persistido sin cambiarlo. Las pruebas antiguas siguen ejecutándose en el modo original; se añaden recorridos equivalentes sobre IndexedDB antes de cambiar el valor por defecto. No activar ni publicar hasta validar Chromium y WebKit.

### K06b-ui2 · Paginación visible y pruebas de integración

El banco deja de crear un nodo DOM por cada ficha: páginas de 80, búsqueda/filtros reinician el desplazamiento y el alta revela su página. Se conserva el orden editorial, la selección y la consulta de testigos. La proyección de compatibilidad aún lee el espacio completo en memoria; la consulta directa del índice y la carga diferida de fichas quedan para K06c. Se añaden pruebas de migración de un banco legado con glosas, marcas, versiones, usos y cuadernos; reapertura sin parámetro; edición y registro; exportación Word/JSON/ZIP y restauración en otro contexto offline; bloqueo y recuperación entre pestañas; divergencia de un cliente antiguo y descarga de la copia durable; y paginación visible. Se mantiene la variante original de las pruebas, sin rebajar sus aserciones. Se protege además la ventana de espera al verificar una restauración y se serializa cierre/reapertura del bloqueo.

## K06c · Corte por defecto (rama de desarrollo)

K06b-ui2 verificado: 71 pruebas unitarias, 88 de Chromium/WebKit, empaquetado. Se retira el selector de backend de la aplicación; IndexedDB es la única autoridad académica escribible. El JSON anterior se importa una vez y queda inmutable, como fuente recuperable. No se publica esta rama. Se actualiza la batería completa de navegador para consultar registros durables y preparar fixtures directamente en IndexedDB; las pruebas específicas de migración parten de un origen sin espacio IndexedDB inicializado. Los auxiliares y la página vacía de prueba están excluidos de la distribución. Se mantiene la comprobación de formatos, documentos históricos, diarios y reapertura offline. La prueba de pérdida de la base posterior al corte debe confirmar que no aparece un banco vacío.

## K06d · Copias parciales del banco

Adaptación del criterio de Scrinium (docs/copias-parciales.md, commit 31b091a839c75f04361bf500959e853e201027eb). Nuevo formato privado kibotos/bank-partial/v1: selección, filtrado completo o banco completo; ficha original con todos sus campos, huella UTF-8 del griego por identificador y SHA-256 canónico del conjunto. No incluye exámenes, diarios, historial ni análisis externos. Importación aditiva tras previsualización, con clasificación de nuevas, idénticas y conflictos. Las colisiones de ID, texto propio literal o identidad documental se excluyen, no se fusionan ni sobrescriben. Se conservan testimonios de distinta identidad bibliográfica aunque compartan texto. Se revisan la revisión durable y los cambios de selección antes de confirmar. Las pruebas verifican integridad, alteraciones, identidad, conservación del espacio y repetición idempotente. Quedan pendientes el intercambio específico de propuestas gramaticales, la importación Word y Dropbox.

Prueba de interfaz K06d: 83 fichas, 82 filtradas a través de dos páginas, selección discontinua de tres, importación a un contexto con una coincidencia y una colisión, verificación de una única alta y conservación literal de los documentos locales; segunda importación sin altas. Las pruebas nuevas siguen pendientes hasta terminar CI.
