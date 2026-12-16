# K05 · Alcance y prioridades ratificadas el 15/12/2026

Kibotos es la aplicación hermana de Scrinium exclusivamente para Griego II (2.º de Bachillerato). No es un generador curricular de primero. El profesor autoriza trabajar según prioridades; no autoriza publicar esta tanda todavía. Los exámenes PAU históricos se incorporarán al final, a partir de los exámenes que facilite el profesor: vincular aparición exacta y preguntas, no priorizar un archivo nacional.

## K05a · depuración no destructiva

- Retirar selectores activos de Griego I, plantilla 6/3/1 y listas de fábrica de primero (399 entradas generales, 172 exigibles, 117 registros etimológicos). No distribuir ni precachear ese archivo. La copia histórica permanece en Git.
- Conservar esquemas y documentos históricos, incluidas copias y diario. Los exámenes antiguos pueden consultarse, exportarse o archivarse sin cambiar el documento activo. Un borrador activo antiguo requiere confirmación para archivarse y crear uno de Griego II. Los cuadernos históricos se consultan y exportan sin nuevas revisiones ni usos. No transformar silenciosamente Griego I en Griego II.
- Léxico no inventa un repertorio nuevo: glosas manuales conservadas; índice propio pendiente de corpus. Programación por conceptos de Griego II, editable; no imponer contenidos.
- No activar PAU 2028 ni importar corpus o documentos privados en esta fase.

## Siguiente orden de trabajo

1. K05b: plantilla libre docente y modelo PAU 2027 seleccionables para nuevos exámenes (5+2+1+2), validación de optatividad, notas, preguntas y exportación. La propuesta 2028 permanece documental.
2. K06: migración del banco y exámenes de localStorage a IndexedDB con inventario de IDs, copia verificada y rollback; índices, paginación, copias parciales; importación Word, PDF y Dropbox independientes siguiendo Scrinium. Mantener historial exacto y no desactivar pruebas previas.
3. K07: delimitar corpus obligatorio CV 2026-27 (Epítome VII 3-17, Protágoras 320c-322d, extractos Lisias 6-26), cotejar límites/variantes y separar texto base, notas, adaptaciones, lecturas literarias y demás biblioteca. Antología de Jenofonte 2028 sólo cuando se publique.
4. K08–K10: motor común Lexicon/Eulexis cuando esté cualificado, análisis por ocurrencia, ratificación, índice morfosintáctico exhaustivo, concordancias, paradigmas atestiguados y banco etimológico ES/VA. No confundir léxico del corpus con exigible.
5. K11–K12: fragmentos equilibrados y preguntas vinculadas a anclas literales, bloqueos independientes, cultura/literatura, cobertura académica por curso. Sin solucionarios ni autocorrección.
6. K13: incorporar testimonios PAU aportados por el profesor y mapear apariciones y preguntas; auditoría integral. No adquirir masivamente exámenes históricos mientras se trabaja el corpus actual.

Referencias de trabajo: Scrinium main 31b091a839c75f04361bf500959e853e201027eb; Kibotos main b6822ccdb34ac0082969418eee326b631fa7298e; documentación PAU y contrato filológico existentes. Los datos privados permanecen locales. Esta fase se mantiene en rama de desarrollo hasta pasar CI y aceptación.

## K05b · modelos activos de Griego II

Se recuperan tres opciones del selector: libre, docente estructurado y simulación PAU CV 2027. Cambiar de modelo crea un nuevo borrador, archivando el anterior sin transferir preguntas, textos ni bloqueos. Se conserva el formato y baremo de los perfiles históricos. El perfil nuevo permite exactamente dos formas textuales distintas para derivación, sean de A, B o una de cada (la extraordinaria 2026 contiene un ejemplo de esta última distribución). El formato de derivación queda versionado: si falta la propiedad en un documento antiguo se mantiene la presentación anterior, sin mutar el documento. No se habilita 2028 ni se inventa el desglose de los seis puntos. Las preguntas todavía se eligen manualmente o mediante las evidencias revisadas ya disponibles. La integración con el corpus y el motor léxico será posterior. Las pruebas de K05a que antes creaban Griego I se ajustan a Griego II; se añade exportación literal de un examen histórico y pruebas de cambio de perfil, optatividad y archivo.
