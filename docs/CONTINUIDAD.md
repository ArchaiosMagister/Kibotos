# Plan de continuidad de Kibotos

## K01 · Base funcional

- Banco de fichas griegas, procedencia propia/PAU/biblioteca, referencias y evidencias confirmadas.
- Lector Perseus con catálogo inicial, selección de secciones consecutivas y copias locales.
- Δοκιμαστής: plantillas provisionales, textos A/B, selección manual de palabras, glosario, preguntas y exportación.
- Léxico general y lista exigible independiente procedentes del repositorio GeneradorExamenes (revisión 2026-12-11). No deducir exigibilidad de la pertenencia al vocabulario general.
- PWA, datos separados de Scrinium, Gentium Book Plus, azul, claro/oscuro/OLED.
- Historial de usos y versiones separados, sin modificar testimonios originales.

## K02 · Biblioteca y corpus PAU

1. Ampliar el catálogo con el inventario CTS de Perseus y, tras licencia, First1KGreek. Prioridad: Jenofonte (Anábasis), Lisias, Platón, Apolodoro, Esopo, Luciano y Plutarco. Excluir poesía de la selección automática inicialmente.
2. Verificar licencia y esquema de citas por edición, conservar XML original y fijar revisión; prueba de extracción por tipo de TEI (divs, hitos, secciones Stephanus).
3. Reunir exámenes oficiales de Griego II, empezando por Comunitat Valenciana. Conservar convocatoria, texto, preguntas y documento original, sin alterar los testimonios. Auditar duplicados textuales preservando referencias.
4. Banco inicial de prosa por dificultad, no asignar niveles gramaticales hasta que existan evidencias.
5. Corpus prioritario íntegro y reutilizable: Biblioteca (tres libros), Epítome (siete capítulos según Frazer) y Anábasis (siete libros). Conservar TEI originales, jerarquía CTS, parágrafos y capas editoriales; no confundirlos con las fichas del banco docente ni con colecciones PAU.
6. Preparar importaciones separadas PAU 2027, futura antología oficial de 50 textos de Jenofonte y adaptaciones docentes de Apolodoro de 30–35 palabras para PAU 2028. No inventar antología, exclusiones o subdivisión de puntuación. Mantener el inventario histórico nacional en paralelo.

## K03 · Motor filológico

- Adoptar un único núcleo común de Lexicon Classicum, integrando genuensis/lector-griego y Eulexis/Bailly dentro de él. No duplicar lectores, índices ni selectores en Kibotos. Reutilizar la lógica contextual de GeneradorExamenes que haya demostrado eficacia y la convergencia privada vigente, previa comprobación de sus regresiones.
- Analizar masivamente los tres originales prioritarios por unidades canónicas, con contexto de oración y vecindad; el pipeline debe valer para cualquier autor. Guardar candidatos nativos, selección contextual, dependencias sintácticas y evidencias exactas con procedencia y versión. Antes de programar un nuevo desambiguador o analizador sintáctico, evaluar corpus existentes y sus licencias mediante alineación con la edición, cobertura y errores por fenómeno.
- Persistencia incremental con identidades por edición/huella, referencia, capa, texto, versión de motor y reglas; reutilizar análisis idénticos y reanudar lotes, sin invalidar correcciones docentes ni migrarlas por semejanza de lema. Separar automático, auditado y ratificado. Véase [contrato filológico y plan de aceptación](CONTRATO-FILOLOGICO.md).
- Glosas castellanas/valencianas con trazabilidad; no omitir lemas no exigibles ni volcar candidatos sin desambiguar. No publicar la integración hasta superar el sistema anterior.
- Taxonomía griega ratificada, presencia/ausencia/incertidumbre/no auditado. Evidencias por posición y ámbito sintáctico; contrastar corpus anotados y licencias.
- Programaciones Griego I/II y cursos 2026–2027 / 2027–2028 independientes. Sin anticipación gramatical.

## K04 · Paridad académica y documental

- Cotejar el modelo oficial PAU y el modelo docente vigente de Griego I. Recuperar las funciones de Examinator y GeneradorExamenes sin duplicar la lógica de selección; generación por pregunta y bloqueo.
- Cuadernos, planificación y selección progresiva, filtros múltiples, editor de listas, importación de Word, copias robustas, sincronización Dropbox con espacios separados, conciliación de usos.
- Exportación Word con maquetación estable y pruebas reales en Word/Pages; PDF, iPad, claro/oscuro/OLED, navegación, teclado virtual, instalación offline y actualización segura.
- No modificar Scrinium, GeneradorExamenes ni ScholaClassica ni desplegar sin autorización y validación.

Las propuestas académicas de K01 son deliberadamente manuales y no deben confundirse con un corpus ratificado o un examen PAU oficial.

## K02.1 · Identidad documental y validación offline (14/12/2026)

- Base comprobada: eef5949007e9296736a2c1e1d26680def4e22c28, PR #1 en borrador. CI de esa base: unitarias correctas; 3/4 recorridos de navegador correctos; WebKit falló en page.reload con la emulación context.setOffline (error interno de WebKit).
- Se conserva cada testimonio por edición/referencia o documento/convocatoria/opción; las coincidencias textuales y variantes ortográficas sólo se presentan para cotejo. El importador de 48 referencias es idempotente y añade el ámbito a las fichas previas sin cambiar sus identificadores. No se presupone que los extractos de Lisias estén ratificados.
- Evidencia manual con posición exacta (UTF-16), selección explícita si el fragmento se repite y compatibilidad con etiquetas anteriores sin posición.
- Service worker: navegación de la aplicación a shell canónico. Prueba real de desconexión del origen en Chromium/WebKit, con sonda no cacheada, recarga y apertura de una pestaña nueva. No confundir la prueba con emulación de red de WebKit ni certificar Safari/iPad real sólo mediante Playwright. Prueba adicional de las 48 referencias, reinicio de importación e IDs previos. Resultados de esta revisión pendientes de CI.
- Repositorio público: los seis PDF del proyecto y las transcripciones privadas no se incorporan al Git. Continúa con importación local de documentos PAU, ampliación auditada del catálogo y contraste de extractos docentes.

## K02.2 · Archivo documental local y lecturas literarias

- K02.1: recorrido Chromium y WebKit superado (incluye desconexión de origen y las 48 referencias); 12/13 unitarias. Se corrige la reimportación del mismo identificador sin perder el testimonio. Pendiente comprobar CI del nuevo commit.
- Archivo PAU local v1: documento identificado por SHA-256 declarado; transcripción por páginas, preguntas originales, notas, opciones, referencias, subrayados comprobados, incidencias y copia de pasajes al banco. Importación atómica, no destructiva e idempotente; copia integral incluye documentos. El fichero original PDF se conserva aparte: el navegador no calcula todavía su huella al importar JSON.
- Catálogo: 22 ediciones; Odisea, Antígona y Lisístrata verificadas por metadatos CTS y declaración CC BY-SA 4.0 del encabezado TEI fijado, no por recorrido íntegro. Citas por verso (libro.verso para Homero); se reservan al comentario. Las cuatro obras locales siguen intactas.
- Los exámenes de 2026 y sus PDF se conservan fuera del repositorio público, en un paquete de importación local. No se declaran resueltos los extractos exactos de Lisias ni la antología de 2028. El archivo conserva la inconsistencia de instrucciones de la extraordinaria de 2026, sin modificar el perfil de generación.
- Siguiente: cotejo de las 48 referencias con cuaderno docente y ediciones, extracción real de nuevas obras, First1KGreek y búsqueda de archivos oficiales de las demás convocatorias; gramática y léxico con evidencias contrastadas.

## K02.3 · Prosa y taxonomía

- Catálogo ampliado de 22 a 34 ediciones. 12 altas con encabezado TEI y licencia CC BY-SA 4.0 comprobados en el mismo commit Perseus; descarga y extracción completa pendientes para las altas. Teogonía sólo comentario. Se descartó Eutifrón en la ruta prevista (404); no se inventa una edición alternativa. First1KGreek pendiente de comprobación individual.
- Repertorio gramatical provisional de 123 conceptos (sin cambiar nombres ni eliminar etiquetas anteriores) organizado en cinco categorías. No se convierte en lista de contenidos exigibles ni exclusiones de 2028. El archivo PAU admite evidencias localizables aportadas en el JSON privado; la validación del modelo comprueba literalidad, etiqueta y posición.
- Contraste documental: los repertorios léxicos externos no son automáticamente exigibles, y los comentarios morfológicos externos requieren revisión individual. Se mantienen los tres ámbitos léxicos separados; el corpus 2026 no se convierte en la antología de 2028.

## K02.4 · Auditoría integral de biblioteca

- K02.3 confirmado: CI completa superada (49370516744). Se añade auditoría independiente de las 34 ediciones: descarga de originales fijados, SHA-256, licencia, URN, comparación byte a byte de las cuatro copias locales, extracción con el lector real en Chromium y WebKit, inventario de referencias repetidas y sin cita. Los resultados se conservan como artefacto de CI, sin publicar los XML descargados. No se considera ratificación filológica.
- El lector rechaza una edición cuyo URN no coincida y separa bloques contiguos para evitar concatenaciones espurias. Pendiente comprobar resultados de ambas matrices y resolver incidencias antes de ampliar el corpus. First1KGreek y cotejo docente siguen pendientes.

## K02.5 · Auditoría cerrada y First1KGreek

- K02.4: auditoría 49371393556 satisfactoria en Chromium y WebKit. 34/34 ediciones; 33.129 unidades extraídas por motor; ninguna referencia duplicada ni sin cita; cuatro copias locales idénticas a los originales. Se conserva el inventario exacto de huellas y resultados en data/library-audit-k02-4.json. Los recuentos iguales no implican identidad de cada cadena: la nueva auditoría añade SHA-256 del contenido extraído.
- Se incorporan tres ediciones con cabecera CC BY-SA 4.0 comprobada de First1KGreek, fijado en ed91552c52530c8f5a3ddf2dd767e899372a804c: Esopo Halm 1872 y Chambry 1925, Pseudo-Luciano Jacobitz 1913. 37 ediciones catalogadas; tres nuevas pendientes de auditoría integral. Las ediciones de Esopo se mantienen separadas; no se equiparan sus numeraciones.
- Proveedor explícito y atribución correcta en ficha, biblioteca, vista previa y Word; compatibilidad con las fuentes Perseus de copias anteriores. Verificación SHA-256 del XML (también caché) para las 34 ediciones auditadas, sin reescribir los testimonios. Fuente First1KGreek restringida a URL fijada y URN concordante.
- Repertorio y perfiles PAU intactos. Pendiente completar corpus histórico, cotejo docente y más fuentes con licencia; no se ha desplegado.

## K02.6 · Corpus docente privado y cierre de la auditoría
- K02.5: CI 49372150841 y auditoría 49372150803 satisfactorias. 37/37 ediciones, 34.091 unidades por motor; SHA-256 de cada XML y de las secuencias de referencias y textos idénticos en Chromium y WebKit. 962 unidades nuevas de First1KGreek. Catálogo consolidado con las 37 huellas verificadas y acta de auditoría data/library-audit-k02-5.json.
- Importación local de lecturas docentes v1: testimonios independientes de las ediciones críticas y del archivo de convocatorias; fuente DOCX identificada por SHA-256 declarado, referencia canónica, grupo de lectura, ámbito y párrafo de origen. Sin traducciones, soluciones ni documentos privados en Git. No convierte el cuaderno en lista oficial de exclusiones.
- Paquete privado preparado fuera del repositorio: 49 unidades rotuladas, 48 referencias distintas; 43 candidatos, 5 de contexto y 1 mixto. Los contextos y mixtos no se ofrecen como A/B; el original permanece consultable e inmutable. La cotejación de formas normalizadas es preliminar y requiere revisión manual; no se certifica una antología oficial.
- Se añade prueba unitaria de importación atómica e idempotente y recorrido de importación local con datos sintéticos. Pendientes: ratificación filológica, archivo histórico, integración léxica común y paridad funcional. No desplegar.

## K02.7 · Corpus prioritario y decisiones de continuidad

- K02.6: unitarias superadas; 6/8 recorridos de navegador superados, los dos nuevos fallaron por un selector ambiguo de título compartido en lista y detalle. Se acota la prueba a la lista sin ocultar testimonios. Pendiente nueva CI.
- Decisiones acordadas incorporadas a K02/K03/K04 y al contrato filológico. Se conservan las revisiones publicadas de GeneradorExamenes y Lexicon como referencia comprobable; no se certifica todavía la paridad de la convergencia privada.
- Se incorporan los XML completos de Biblioteca y Anábasis con el mismo origen, revisión, licencia y blob que sus ediciones ya auditadas. El Epítome completo ya estaba local. Seis obras locales; los nuevos originales no se siembran automáticamente en el banco de fichas.
- Corpus canónico separado del lector ordinario: 1.855 referencias (Biblioteca 209, Epítome 177, Anábasis 1.469), de las cuales 1.839 pertenecen al texto principal. Las cuatro citas de Epítome 2.15/6.15a–c y doce parágrafos con del de Anábasis se conservan consultables con su condición editorial. Se preserva el original y no se permiten saltos entre referencias en un pasaje docente.
- Navegación jerárquica y apertura offline; auditoría de las nuevas huellas de estructura en ambos motores. Resultados de K02.7 pendientes. Próxima tanda: validar CI, archivo histórico PAU, preparar almacenamiento/cola de análisis y contraste con fuentes anotadas. No desplegar.

- Primer contraste documental de fuentes anotadas: inventario machine-readable en data/annotated-source-inventory.json y [informe](CORPUS-ANOTADOS.md). GLAUx registra las tres obras, con 105.597 tokens declarados y una capa AGDT para Biblioteca. Rutas XML reales y alineación pendientes; no importar datos de licencia no comprobada. Las fuentes derivadas no constituyen testimonios de análisis independientes.

### Cierre técnico K02.7

- Código probado en `2412f0074ba3208b976e957a3703536e9acdb857`: unitarias y comprobación sintáctica superadas; 10/10 recorridos de navegador (49374935607), incluyendo el importador docente corregido, recarga offline y navegación jerárquica de los tres originales. Auditoría 49374935961: 37/37 ediciones, 34.091 unidades ordinarias, seis copias locales byte a byte; ambas matrices coinciden íntegramente, incluidas las huellas SHA-256 de las tres estructuras canónicas. Resultados conservados en data/library-audit-k02-7.json. En el corpus prioritario se verifican 1.855 referencias, 1.839 principales y 16 editoriales consultables. No se afirma todavía una ratificación filológica ni disponibilidad física en iPad.
- Siguiente: identificar ficheros y licencias de cada capa GLAUx/AGDT, alineación y recuperación del paquete común privado de Lexicon con pruebas exactas de Generador; avanzar archivo PAU histórico. No iniciar un motor paralelo. Ningún análisis masivo se ha ejecutado aún.

## K02.8 / K03.1 · Corpus anotados y alineación de ocurrencias

- Localizados los cuatro XML de contraste: tres GLAUx con marcas manual/auto y referencias, más AGDT original de Biblioteca I.1.1–I.4.1. Fijados blobs y revisiones en el inventario; no se copian anotaciones al repositorio público.
- Añadida identidad reutilizable por edición/huella/ref/capa, SHA-256 de texto y posiciones UTF-16 usando el tokenizador existente. Alineación conservadora por referencia y coincidencias forzadas; no se decide un lema ni se ratifica una construcción por alinearla. Distingue variantes NFC/apóstrofo y caja, ambigüedad, conflicto, ausencia y límites. No reubica referencias editoriales. Auditoría independiente en Chromium/WebKit, estadísticas por referencia y comparación AGDT/GLAUx. Los resultados pendientes se registrarán con la ejecución exacta. La persistencia y el motor común todavía no se activan.

## K03.2a · Persistencia incremental (infraestructura)

- Almacén IndexedDB propio de resultados derivados, sin motor duplicado ni preferencias léxicas nuevas. Identidad exacta por unidad/capa/huella/tokenizador y contexto/revisiones. Cola reanudable con reservas y control de concurrencia; guardar resultado automático y finalizar trabajo en una transacción. Revisiones explícitas auditadas y ratificadas append-only, sin sobrescribir análisis ni originales. Contrato en [ALMACEN-ANALISIS.md](ALMACEN-ANALISIS.md).
- Se añaden pruebas unitarias de identidad y evidencia, y recorrido Chromium/WebKit con dos pestañas, caída simulada, reintento, evidencia incorrecta, revisión explícita, nueva versión y reapertura offline. La conexión real a Lexicon, importación/exportación privada de la base y UI de auditoría quedan pendientes. No se han ejecutado trabajos de producción ni añadido anotaciones a fichas. Pendiente comprobar CI.

- La CI ordinaria de K03.1 ha pasado (49376503561); el workflow independiente recién añadido no figura entre las ejecuciones de ese commit. Se integra la auditoría externa en el workflow de biblioteca ya operativo, en un job separado, sin duplicar la auditoría ni introducir las fuentes externas en artefactos.

### Evidencia directa K03.1 y prueba de persistencia

- K03.2a, commit 04aefd285b7a8f32f34494cecdc32ebc72523f5d: CI 49376873317 con unitarias y navegador superados, incluida la cola transaccional, concurrencia, errores, revisión y reapertura offline. La auditoría externa todavía no aparece como ejecución independiente de los commits de esta rama; se conservan sus comprobaciones en library-audit, sin afirmar resultado de esa CI.
- Cotejo directo v1 de XML completos y blobs recuperados, con funciones reales y DOM temporal: 90.645/91.041 ocurrencias principales alineadas con GLAUx (99,565 %), 396 sin ancla, 1.062 de oraciones manuales y cuatro variantes de caja. Inventario de 106.520 nodos XML vs 105.597 del catálogo. Estadística de AGDT y discrepancias en data/annotation-audit-k03-1-preliminary.json. No se guarda ningún lema/anotación externa ni se promueve a auditado/ratificado. No equivale a validación por ambos navegadores.
- Alineación v2: rangos explícitos abreviados conservados y resueltos sólo si sus extremos y todas las referencias son de texto principal; componentes disjuntos para impedir doble asignación. CI y recálculo v2 pendientes. Se mantienen los nodos sin referencia como no anclados.

- Evidencia v2 de Biblioteca guardada: GLAUx 26.935 anclas sin cambios; AGDT 997 (140 nuevas), 20 referencias, 55 nodos sin referencia y 14 no resueltos entre los que sí la tienen. Cotejo común de 994 ocurrencias y discrepancias exactas documentadas; no se identifica acuerdo con corrección ratificada. CI confirmada del almacén: 24/24 unitarias, 12/12 recorridos Chromium/WebKit, 49376873317. Siguiente: cerrar CI del alineador v2, habilitar respaldo/recuperación del almacén y conectar las anotaciones como evidencias de contraste del motor único (sin alterar el selector ni introducir un lector paralelo). Archivo histórico PAU y cotejo docente permanecen pendientes.

## K03.2b · Pausa de Lexicon y copias de análisis

- Lexicon queda aplazado expresamente por el profesor; preservar contrato y no duplicar motores. K03.1b comprobado: CI 49377909817 y 49378141959 satisfactorias. La auditoría externa completa en ambos motores sigue sin ejecución confirmada; no confundir con cotejo directo.
- Añadidas copias de análisis JSON privadas, independientes de la copia académica: instantánea consistente, importación atómica no destructiva, confirmación de revisiones, validación de referencias y hashes, detección de conflictos y cadenas de revisión, no exportar reservas vivas. UI en Historial, solicitud de persistencia del navegador. Se añaden pruebas unitarias y de navegador con recuperación desde base vacía, repetición y conflicto. Validación de K03.2b pendiente.

## K03.3a · Anotaciones externas independientes de Lexicon

- Implementada importación local de los XML fijados del inventario, con verificación de blob y SHA-256, alineación por referencia y almacenamiento por unidad. Solo capa de contraste automática; preserva etiqueta, lema y dependencia originales con sus identidades y anclas, atribución/licencia y fuente. No se ejecuta lematizador, no se modifica vocabulario, no se alimenta el banco de preguntas ni se hacen ratificaciones. Consulta por parágrafo de Biblioteca, copias independientes. Reimportación idempotente y conflictos sin sobrescritura. Añadidas pruebas unitarias y de navegador con XML sintético; CI pendiente. Los XML de producción no se han importado al almacén de usuario ni distribuido.

## K02.8b · Inventario histórico valenciano

- Localizado índice oficial UJI 2011–2026 (32 convocatorias enlazadas); tercera convocatoria DANA de 2025 separada; dos plazas 2010 candidatas de índice secundario. 35 plazas, no 35 exámenes. Identificados 8 enlaces directos de Grec II para 2021–2025, sin acceso a los PDF en la consulta web. La página julio 2022 tiene título contradictorio: queda sin ratificar. Los dos PDF 2026 ya aportados y procesados privadamente se identifican por hash. Véase [PAU-ARCHIVO-HISTORICO.md](PAU-ARCHIVO-HISTORICO.md).
- Inventario consultable offline (enlaces externos requieren red), independiente del archivo documental y banco. No se declaran importaciones ni se copian preguntas o PDF al repositorio público. La adquisición y cotejo de históricos siguen pendientes.
- K03.2b confirmado: CI 49379052034, 27 unitarias y 14 recorridos de navegador superados. K03.3a CI en curso al registrar esta nota. Lexicon sigue aplazado, sin tocar su repositorio.

## K04.1a · Buscador gramatical: núcleo de evidencias

- K02.8b validado: CI 49379893911 unitarias y navegador superados. K03.3a: 28 unitarias, 16 recorridos. Lexicon sigue aplazado.
- Referencia de Scrinium fijada (9a1e69f, README): búsqueda por familias, términos sin orden ni tildes, etiquetas confirmadas y propuestas opcionales. Se añaden cuatro categorías generales para proyectar rasgos explícitos de AGDT/GLAUx sin inventar subtipos (127 conceptos provisionales). Fuente de tagset fijada. El buscador separa etiquetas registradas, auditadas, ratificadas, pendientes y propuestas externas; evidencias literales y dependencias con dos extremos alineados; corpus y banco separados. Lectura por cursor de IndexedDB. No hay motor nuevo. Pruebas y documentación del núcleo; UI pendiente de la siguiente incorporación. No se ha ratificado ni importado anotación de producción.

## K04.1b · Interfaz compartida del buscador

- Buscador accesible desde Banco, Biblioteca y Δοκιμαστής; familias, búsqueda libre de conceptos, selección múltiple todos/alguno, ámbitos separados, propuestas opt-in, filtros PAU/autor/obra/dificultad y exclusión de usados. Vista íntegra y evidencias resaltadas por posiciones, paginación. Guardar/copy A/B de corpus verifica el original y no añade etiquetas. Confirmación explícita de una evidencia en banco con procedencia/rangos; editor distingue legado y pendientes. No se toca Lexicon. Añadido recorrido de navegador con banco y XML sintético. CI pendiente.

## K04.1c · Cierre de auditoría previa y comprobación con corpus reales

- Recuperada ejecución push 49378129043 (job annotations 151969046396): 2/2 Chromium/WebKit, matrices completas idénticas, cuatro XML verificados por blob y SHA-256; 90.645/91.041 GLAUx y 997 AGDT, sin cambios respecto al cotejo directo. Se registra data/annotation-audit-k03-1b.json con huellas exactas. La incertidumbre previa sobre ejecución estaba en la consulta de runs de PR, no en la auditoría.
- Optimizada la importación de anotaciones: transacción por fuente y claves individuales, no copia/exportación de la base entera. Se reutiliza ficha de banco idéntica al elegir un original. Auditoría ampliada con almacenamiento real aislado, reimportación y buscador gramatical en los cuatro XML completos. Nueva CI pendiente. Los resultados no se publican como etiquetas docentes. Respaldo fragmentado pendiente si el volumen supera el límite. K04.1a validado en CI 49382055462.

- K04.1b: unitarias superadas; 16/18 recorridos superados, los dos nuevos fallan al identificar por nombre exacto el selector de conceptos (49382407214). Se asignan nombres accesibles explícitos a los controles del buscador, con prueba de visibilidad y selección por rol. No se suprime ni se rebaja la prueba. Nueva CI pendiente.

- K04.1c: auditoría de producción 49382868514 completada satisfactoriamente (biblioteca 37 ediciones y anotaciones 2/2). Matrices Chromium/WebKit idénticas; importación y repetición reales de cuatro XML en base aislada. 1.839 unidades, 1.859 resultados, 0 revisiones, 86.715 propuestas de 37 conceptos; 22 referencias con dual, ninguna proyección espuria de genitivo absoluto. Registro data/grammar-audit-k04-1c.json. Volumen serializado de resultados 98.689.419 bytes; respaldo fragmentado prioritario antes de ampliar corpus. UI con etiquetas accesibles corregidas pendiente de CI de K04.1d. No desplegar ni integrar Lexicon.

- K04.1d confirmado: CI 49383252388, 32/32 unitarias y 18/18 recorridos Chromium/WebKit. El selector accesible, la búsqueda compartida, los estados y la ratificación explícita del recorrido nuevo pasan sin reducir las pruebas. Pendiente respaldo fragmentado, ampliación de reglas gramaticales complejas contrastadas y Cuadernos. Lexicon sigue aplazado.

## K04.2a · Copia fragmentada del almacén de análisis

- ZIP privado con inventario/huellas SHA-256, fragmentos autosuficientes por unidad y cadenas de revisión, instantánea en una sola transacción, sin reservas activas. Verificación completa previa a cualquier escritura; fusión atómica por fragmento, reanudable e idempotente, no globalmente atómica. Se optimiza la importación JSON para no clonar todo el almacén; solo carga registros del ámbito importado. Se mantiene copia JSON anterior. Pruebas unitarias y de navegador con tres fragmentos, manipulación del último, restauración vacía e idempotencia. CI pendiente. Lexicon aplazado.

## K04.3a · Cuadernos: primera fase editorial

- Implementados Cuadernos con copia editorial independiente del banco, tarjetas ordenables y descartes recuperables, incorporación múltiple, preguntas y vocabulario manual, subrayado, sintaxis, vista previa y exportación Word/impresión PDF reutilizando formato existente. Programación editable fondo/progresivo/excluido sin generador todavía; no anticipar contenidos. Diario IndexedDB, comparación de cabecera entre pestañas, recuperación no destructiva, copia individual JSON y uso explícito por revisión exacta en Historial. Pruebas unitarias/navegador añadidas. Limitaciones y fases pendientes en [CUADERNOS.md](CUADERNOS.md). No publicar ni activar Lexicon.

- Ajustes de seguridad del editor: el guardado captura un borrador y su cabecera al iniciar; los cambios posteriores permanecen sin guardar, no se sustituyen por la respuesta anterior. Se bloquean cambios de cuaderno durante guardado y se aíslan operaciones estructurales. Las copias ZIP han pasado CI 49384733674; Cuadernos en validación.

- K04.3a CI 49385283735: 35 unitarias superadas, comprobación sintáctica fallida por un paréntesis sobrante del diálogo del diario. Corregido; análisis sintáctico directo de app.mjs superado. Nueva CI pendiente.

## K04.3d · Historial compartido y prueba de copia real

- Usos de cuadernos integrados en las marcas del banco, consulta de usos exactos, advertencia de reutilización y filtro excluir usados del buscador. Se conservan las copias editoriales y el historial de revisión; no se mezclan formatos de examen/cuaderno.
- Ampliada la auditoría de corpus a respaldo ZIP completo y restauración en una base aislada vacía, con recuento y consulta real de dual tras recuperar; prueba aún pendiente. No se toca el almacén del profesor. Corrección sintáctica del editor realizada en K04.3c; nueva CI pendiente. Lexicon en pausa.

- Ajuste del diálogo de diario y prueba ampliada: apertura efectiva del diario, Word real con título editado y marca del banco al recuperar un uso de cuaderno. Validación de navegador pendiente.

### Validación de K04.2/K04.3

- K04.2a: CI 49384733674, 33/33 unitarias y 20/20 recorridos; recuperación ZIP, integridad previa y repetición superadas. Auditoría de biblioteca/anotaciones 49384715942 superada.
- K04.3c/d: CI 49385543816 y 49385803016 con 22/22 recorridos Chromium/WebKit. K04.3e: 36/36 unitarias y comprobación sintáctica superadas (49386017194); navegador pendiente de resultado al cerrar esta tanda. El fallo de sintaxis inicial y la referencia errónea del diario están corregidos en K04.3c/e.
- Auditoría con ZIP de tamaño real 49385802657: biblioteca superada; restauración de anotaciones pendiente de resultado al cerrar esta tanda. No se certifica el rendimiento en iPad físico. Siguiente: cerrar esta auditoría y prueba ampliada del diario/Word, consolidar programación acumulativa de Cuadernos y ampliar evidencias sintácticas complejas con contraste. Continúa aplazada la integración Lexicon; PR en borrador, sin publicar.


## K04.4a · Programación acumulativa asistida

- Cierre comprobado de K04.3e: ejecución 49386017194, trabajos unit y browser satisfactorios. Auditoría 49385802657: biblioteca y anotaciones satisfactorias; el ZIP completo de análisis se restaura en una base aislada y ambas matrices coinciden. No equivale a una prueba en iPad físico.
- Programación por cuaderno y curso explícito, cuotas orientativas por etapa, preselección estricta por evidencia positiva y veto de conceptos registrados excluidos, futuros o sin asignar. Selección sólo tras revisión docente de todo el texto, conservada por ámbito y copia exacta; nunca inferir ausencias. Orden acumulativo e invalidación al cambiar ámbito o texto. Se mantienen incorporación manual, diario y descartes. Pruebas unitarias y Chromium/WebKit añadidas; CI pendiente. Lexicon sigue aplazado. Véase CUADERNOS.md. No se publica.

- K04.4a: unitarias y comprobación sintáctica superadas (49388522020, job unit); navegador aún en ejecución. K04.4b: estados de revisión visibles por tarjeta y evidencias focales, confirmación explícita de cambios de asignatura/año y veto de duplicados del original aunque se haya editado la copia. Nueva validación pendiente.


## K04.5a · Sintaxis compleja

- Cierre K04.4b comprobado: CI push 49388745146 satisfactoria; K04.4a push y PR satisfactorias. No se altera el diario ni el corpus del profesor.
- Se incorporan 17 conceptos complejos de la taxonomía existente como propuestas opt-in, con reglas AGDT/GLAUx explícitas y rangos de todos los nodos: genitivo absoluto, participios concertado/atributivo/sustantivado/predicativo/completivo, infinitivo articular, AcI/no concertado, relativas y subordinadas con conjunción y función inequívocas. Se conserva la revisión de las reglas básicas. Sin nuevos motores, ni escritura de resultados de producción ni ratificaciones.
- Pruebas positivas y negativas de caso, concordancia, función, alcance, artificiales, anclas duplicadas y nexos polisémicos. Se amplía la auditoría reproducible a recuentos por concepto/fuente, índice de candidatos y contraste diagnóstico con SG de AGDT en la auditoría aislada. Resultados pendientes. Siguiente: cerrar matrices y revisar candidatos reales; estudiar importación versionada de SG para los valores semánticos de participio que no cabe deducir de un postag. Lexicon sigue aplazado, PR en borrador, sin publicar.

- K04.5a: unitarias y comprobación sintáctica superadas (49389697467, job unit); auditoría y navegador en curso. K04.5b incorpora recorrido real del buscador sobre el texto de Biblioteca 1.3.2 y grafo sintético mínimo: tres rangos resaltados, opt-in, ratificación expresa con procedencia y conservación de texto/análisis. Pendiente CI del nuevo commit.


## K04.6a · Semántica original SG
- Cierre K04.5 confirmado: 49389697338 (auditoría completa), 49389917104/49389930274 (pruebas). Resultados: 213 unidades para genitivo absoluto, 673 participio concertado, 345 atributivo, 286 AcI, 224 relativas; 0 propuestas de participio predicativo por OCOMP en el corpus. No son ratificaciones.
- Capa independiente y versionada SG de AGDT, importación atómica con el cotejo, sin reescribir resultados previos. 14 conceptos proyectables sólo con etiqueta SG explícita y dependencias locales inequívocas. Se muestran fuente/etiqueta original en Biblioteca y buscador. Respaldo/recuperación y pruebas de compatibilidad; GLAUx y Lexicon no se alteran. No se añaden anotaciones al banco automáticamente. CI pendiente.

- K04.6a: unitarias y sintaxis superadas (49391387019); auditoría completa y navegador aún en ejecución. K04.6b añade comprobación de correspondencia íntegra de la capa SG, deduplicación de evidencias del mismo origen y recorrido de actualización desde un cotejo ya revisado. Se guarda el resumen reproducible de K04.5. No se toca Lexicon ni se publica; CI del nuevo commit pendiente.

## K04.7a · Δοκιμαστής
- K04.6a: push 49391387019 y PR 49391399351 satisfactorias. K04.6b: job unit 49391654210 satisfactorio, navegador y auditoría aún pendientes al comenzar.
- Regeneración aislada y bloqueo persistente para las cuatro preguntas vinculadas de cada opción de los perfiles CV/docente, a partir de evidencias exactas auditadas/ratificadas; no se confunden con propuestas. Avisos de reutilización y duplicidad A/B. El repertorio etimológico por UD de Griego I no se aplica automáticamente a Griego II. Modelos y puntos existentes intactos; Lexicon aplazado. Véase DOKIMASTES.md. Pruebas añadidas, CI pendiente. Sin publicación.

- K04.6a/b cerradas: CI 49391654210 y 49391671099, auditoría 49391654198 completas. 1.839 unidades, 1.879 resultados (20 SG), 784 etiquetas SG, 29 propuestas de participio temporal, 8 causal, 7 subordinada temporal, 2 infinitivo final, 1 participio final, 1 subordinada final, 1 condicional; recuperación íntegra con 12 unidades de consulta semántica y 22 de dual. Sin ratificaciones. K04.7a unitarias y sintaxis superadas (49392299821); K04.7b selector con filtros, previsualización y prueba de aislamiento A/B; CI pendiente. Sin publicar.

## K04.8a · Historial y paridad documental
- Por decisión del profesor se aplaza la adquisición nacional PAU; conservar inventario y archivo existentes, sin añadir convocatorias. Priorizar Δοκιμαστής, Cuadernos y fiabilidad local/Dropbox. Lexicon continúa aplazado.
- K04.7a push y PR satisfactorias (49392299821/49392316973); K04.7b unitarias superadas, navegador pendiente al comenzar esta tanda.
- Historial con filtros, extractos A/B, uso exacto recuperable a Word/.examen, edición independiente de datos académicos, deduplicación de nuevos guardados/usos idénticos y ocultación reversible de borradores ya registrados. Detección del testimonio original aunque la copia se haya adaptado. Word incluye tipo de examen como en vista previa. Pruebas añadidas, CI pendiente. Sin publicación.

- K04.7b PR 49392515673 superada. K04.8b incorpora prueba de navegador de historial y exportación exacta, y corrección de coincidencias parciales de formas CV. CI nueva pendiente. Prioridad siguiente: actualización explícita de copias editoriales desde el banco, preservar y revisar dependencias; después integridad de copias locales y sincronización. Archivo nacional PAU y Lexicon aplazados.

## K04.9a · Motor común de actualización editorial
- K04.8a push 49393130455 completa. K04.8b pendiente al iniciar. Se incorpora el cotejo literal compartido de subrayados, fragmentos y preguntas CV, con confirmación obligatoria y retirada explícita, título editorial separado, detección del testimonio original en usos de cuadernos. Esta primera revisión del modelo requiere conectar el diálogo de revisión a ambos editores (K04.9b). No se amplía PAU nacional ni se integra Lexicon. Sin publicación.

- K04.8b push y PR 49393310917/49393325178 completas. K04.9b conecta el motor común de actualización al examen y al cuaderno mediante diálogo con copias resaltadas, confirmación y retirada explícita; protege contra cambios posteriores al abrir el diálogo. Conservación de versión previa de examen y título editorial separado, diario de cuaderno al guardar. Se añaden recorridos de navegador de cancelación, conservación de preguntas/otra opción y recuperación. Pendiente CI. Sin archivo nacional PAU ni Lexicon.

## K04.10a · Protección local de escritura
- Archivo PAU nacional y Lexicon aplazados. Se protege el banco, exámenes e historial con un Web Lock exclusivo por origen (HTTPS/localhost), sin migrar ni cambiar el JSON existente. Una segunda pestaña lee, exporta y puede recuperar edición tras cerrar la propietaria; un guardado rechazado conserva el primer intento válido para descarga, no lo fusiona ni sobrescribe. Cotejo de la cadena persistida detecta cambios ajenos al bloqueo. Sin Web Locks, sólo lectura: no se afirma seguridad de dos escrituras localStorage sin coordinación. El diario de cuadernos mantiene su control de cabecera transaccional independiente. Evita recarga automática de PWA con cuaderno pendiente o intento rechazado. Pruebas unitarias y de dos pestañas reales; CI pendiente. No equivale a sincronización entre dispositivos ni recuperación de todos los campos aún no guardados.

- K04.10b: corrige la prueba de liberación de bloqueo esperando la finalización real de la solicitud, protege la actualización PWA y cierre con intento pendiente. Se prepara ZIP académico verificable (banco/exámenes/usos/colecciones/archivo PAU local y diarios de todos los cuadernos). Exportación de todos los diarios en una lectura transaccional; importación conjunta en una transacción con reversión íntegra ante divergencia. Huellas SHA-256, rutas y límites estrictos. Se mantiene separado el ZIP de análisis por tamaño. Modelo y prueba de navegador; pendiente conectar controles de exportación/restauración y ejecutar CI.

- K04.10c conecta copia académica al Historial: exportación verificada, vista de recuentos, copia previa descargable y confirmación de sustitución del espacio JSON. Diarios se fusionan antes, atómicamente entre sí; si falla después localStorage, no se borran diarios ni se sobrescribe banco y se informa de recuperación parcial reintentable. ZIP de análisis independiente. Prueba UI añadida; CI pendiente. [Alcance de publicación](ESTABILIDAD-Y-PUBLICACION.md): tres paquetes de cierre sin nuevas funciones, Dropbox como fase adicional pendiente de decisión, PAU nacional/Lexicon aplazados. Sin publicar.

- K04.10d distingue un fallo de refresco posterior a una restauración exitosa de un fallo de escritura; añade prueba de cuota agotada que conserva banco e intento. K04.10a primera unitaria falló al liberar bloqueo simulado (corregida en b, 49395375389 unit satisfactoria); K04.9a/b push/PR completas. Última CI navegador y matriz de recuperación aún pendientes. No se publica.

## K04.11a · Cierre de fiabilidad
- K04.10b/c/d completas: push 49395375389, 49395618062, 49395937165 y sus PR; las unitarias y navegador de la última cabecera pasan. Se mantiene la copia académica/analítica separada.
- Corrige pérdida del borrador de ficha al navegar o redibujar el banco: campos de ficha actualizados durante escritura, borrador en memoria con detección de cambios, confirmación al cambiar ficha, comprobación del testimonio previo al guardar. No sustituir espacio ni actualizar PWA con cambios pendientes. La activación manual de la PWA sólo se concede si el cliente solicitante es el único de su ámbito; las instalaciones recargan los recursos desde origen, no la caché HTTP. Prueba de actualización real del service worker en servidor de CI con una segunda versión del caché, dos pestañas y banco persistido. Pendiente resultado de K04.11a. Sin publicar.

- K04.11b añade recuperación de ZIP real en contexto de navegador limpio: banco, examen A/B, versión, uso, colección y diario con descarte y notas se cotejan íntegramente, también tras desconectar el origen. Pulido de anchos, textos largos, diálogos, encabezado/pie y vista previa; matriz automatizada de seis secciones y dos diálogos, cuatro tamaños, tres temas, zoom 120%, Chromium/WebKit. Capturas sintéticas como artefacto CI. No equivale a revisión manual de todas las capturas ni prueba física iPad. Pendiente CI. Sin ampliar prestaciones.

- K04.11c: iguala la cabecera de atribuciones de la vista previa y el DOCX; conserva los encabezados junto al párrafo siguiente en Word sin inmovilizar todo el pasaje. Añade cotejo de contenido y subrayados entre vista previa, impresión y OOXML (modelo CV A/B y cuaderno largo), márgenes y exclusión de datos docentes privados. Prueba Chromium de PDF multipágina y artefactos de ejemplo sintético. No supone comprobación del motor de Word/Pages ni de la impresión física de iPad. CI pendiente.

- K04.11d: K04.11a unitarias correctas y 42 recorridos de navegador superados, pero los dos recorridos nuevos de actualización fallaron al localizar el campo Texto griego tras volver a la ficha (49397723314). Se hace explícito el nombre accesible de los controles de campo y se limita el cotejo documental a la vista previa de main, excluyendo el DOM de impresión oculto. CI pendiente sobre la nueva cabecera; no se da por cerrada la actualización.

- K04.11e: la matriz de K04.11b (49398073112) superó 50/54 recorridos, incluida recuperación en contexto limpio y offline en ambos motores; pendientes dos fallos de nombre accesible (abordados en d) y dos desbordamientos WebKit de los campos de selección Edición (Biblioteca, iPad horizontal) y Concepto (Cuadernos, móvil). Se elimina el mínimo intrínseco de la pista de grid y se acota el ancho de los controles nativos, manteniendo las aserciones originales. K04.11c unitarias correctas; los dos recorridos documentales de c fallaron por selector ambiguo, corregido en d. CI pendiente.

- K04.11f: CI de K04.11d confirma 59/59 unitarias y 54/56 recorridos de navegador (49398452188); actualización PWA y cotejo Word/impresión aprobados en ambos motores, PDF Chromium multipágina aprobado. Sólo permanecían los dos desbordamientos WebKit abordados en e. Revisión de procedencia: JSZip 3.10.2 coincide exactamente con blob upstream cf35e3c945d9600ce6795552eca87eac570b8ec2; se incluyen licencias upstream y avisos de pako/zlib, lie, immediate, setImmediate, sin decidir licencia general del proyecto. Se añade documentación de fuentes y privacidad y prueba de la ruta /Kibotos/ con PWA, biblioteca, examen, Word y restauración offline; servidor CI solamente. CI pendiente, sin publicar.

- K04.11g: revisión visual directa de ocho capturas sintéticas K04.11d y de las muestras PDF/DOCX obtenidas del artefacto 16811578412. PDF Chromium A4: examen 2 páginas y cuaderno 6. El render LibreOffice del Word anterior: examen 3 páginas (tercera sólo final de URL), cuaderno 7. El exceso de separación entre líneas se debía al párrafo independiente por salto de línea; se cambia a saltos w:br dentro del mismo párrafo, se mantiene atribución íntegra en un párrafo con keepLines y espaciado compacto y se evitan cortes en preguntas cortas de cuaderno. Márgenes, fuente y contenido intactos. Se separan también los metadatos visuales de autor, obra y referencia mediante elementos flex distintos. Pendiente verificar nuevo render; no se pretende sustituir pruebas físicas en Word/iPad por LibreOffice.

- K04.11h: K04.11e (49399353858) mantuvo 54/56; el ajuste general de grid no bastó para los dos desplegables de WebKit. Se otorga espacio propio a Edición y Concepto, conservando el select HTML y su menú nativo; se normaliza sólo su apariencia cerrada, con flecha CSS y límites intrínsecos. Se amplía la información geométrica de fallos sin cambiar tolerancias. Pendiente revalidar.

## K04.12a · Preparación del candidato
- K04.11h: 60/60 unitarias (49400584788), navegador pendiente al comenzar esta fase. Se prepara 1.0.0-rc.1, explícitamente candidato local, no publicado. Inventario de distribución cerrado que coincide exactamente con precaché y service worker, paquete reproducible desde el commit, SHA-256 por archivo y del ZIP, verificación del catálogo y avisos, sin datos privados ni código de pruebas en site. CI comprueba construcción en unit y sólo genera el artefacto descargable tras unit/browser satisfactorios sobre la misma cabecera de rama. Instrucciones de prueba Mac y iPad (HTTPS separado; no alojamiento creado). No hay autorización de publicación ni se proclama estable.

- K04.12b: K04.11h (49400584788) superó 60/60 unitarias y 57/58 navegador. Los selectores Edición y Concepto ya pasan en WebKit; quedó un desbordamiento de 5 px en Repertorio de Léxico en móvil. Se aplica el mismo tratamiento de ancho y apariencia cerrada. La prueba documental y actualización PWA de h pasan en ambos motores; revalidación del candidato exacto pendiente. No se publica.
