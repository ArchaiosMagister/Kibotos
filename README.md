# Κιβωτός · Kibotos

Banco de textos griegos y creador de exámenes **Δοκιμαστής (Dokimastes)**, aplicación hermana de Scrinium. K01 es un desarrollo preliminar, no una publicación docente certificada.

## Ejecutar

Node 22+: `npm test`. Para probar la interfaz: `python3 -m http.server 8123` y abrir http://localhost:8123/. No se debe abrir mediante file:// (módulos ES y PWA requieren un servidor).

## Alcance y fuentes

- Scrinium, commit 9a1e69f21904d8ec9a6927d323c3a410848c8433: arquitectura de banco, copias independientes de pasajes, A/B, versiones e historial de usos. El motor y el corpus latinos permanecen intactos. Se adapta el modelo de colecciones de `app/bank-collections-model.js` a un espacio de nombres propio.
- GeneradorExamenes, commit 4e6115ea9dce3753ce4fae6b77e7014f5ead2207: vocabulario general extraído de index.html, lista exigible griega exclusivamente de required-latin-units.js (revisión 2026-12-11), programa etimológico de index.html. Las listas locales personales que sólo existan en un navegador no se han importado. Las unidades históricas no equivalen automáticamente a la programación actual. No se convierte el banco general en exigible.
- Perseus, commit daa9bbe6fd77ade271b9fd90838dddd1edb6ea55, catálogo ampliado a 34 ediciones Perseus, auditadas en dos motores; seis originales TEI íntegros conservados localmente (incluidas las tres obras prioritarias). Cada edición descargada requiere licencia explícita CC BY-SA 4.0 en su cabecera TEI. Atribución: Perseus Digital Library, Tufts University, [proyecto](https://www.perseus.tufts.edu/), [repositorio fuente](https://github.com/PerseusDL/canonical-greekLit/tree/daa9bbe6fd77ade271b9fd90838dddd1edb6ea55). La extracción modifica únicamente presentación y excluye aparato/notas; no es una edición crítica ni una certificación filológica. Los originales conservan sus licencias; ofrecer correcciones a Perseus.
- First1KGreek, commit ed91552c52530c8f5a3ddf2dd767e899372a804c: Esopo (Halm y Chambry) y Pseudo-Luciano (Jacobitz), licencia CC BY-SA 4.0 en cabeceras TEI. Atribución Open Greek and Latin / [First1KGreek](https://github.com/OpenGreekAndLatin/First1KGreek/tree/ed91552c52530c8f5a3ddf2dd767e899372a804c), edición y URL individual; conservar licencia y reconocer la extracción de texto. No se confunden ediciones del mismo autor.
- Δοκιμαστής: LSJ, δοκιμαστής, examinador, Lisias 26.16 y Platón Leyes 802b. https://atlas.perseus.tufts.edu/dictionaries/entry/urn%3Acite2%3Ascaife-viewer%3Adictionaries.v1%3Alsj-n27864/

## Pendientes

Motor Lexicon/Eulexis común con selección contextual; morfología automática auditada, glosas ES/VA; corpus PAU nacional auténtico; programación vigente Griego I y II independiente; Cuadernos; revisión del DOCX nativo en Word/iPad; sincronización Dropbox; migraciones y copias integrales; revisión visual Chromium y WebKit. Las plantillas iniciales de examen son editables y no equivalen a modelos oficiales PAU. No hay solucionarios.

K01: DOCX nativo mediante OpenXML y JSZip reutilizado de Scrinium (MIT/GPL, licencia en la cabecera de vendor/jszip.min.js). Gentium Book Plus (SIL OFL) reutilizada de GeneradorExamenes. La exportación PDF emplea impresión del navegador. La consulta léxica y la generación de étimos son operativas; no son lematización automática.

## K02 — PAU valenciana de Griego II

Modelo docente y PAU CV 2027 seleccionables en el editor, con puntuación y optatividad estructuradas, validación previa a la exportación y borradores anteriores preservados. La propuesta PAU 2028 permanece documental. La biblioteca incluye 37 ediciones catalogadas (6 locales; 37 auditadas en K02.5); el importador de lecturas vigentes incorpora referencias de Perseus, no transcripciones de convocatorias ni extractos ratificados. Véase [documentación PAU](docs/PAU-GRIEGO-II.md). No se incluyen los archivos docentes privados.

Corpus prioritario íntegro de Apolodoro y Jenofonte, jerarquía canónica y aparato editorial separado. [Contrato filológico y criterios de aceptación](docs/CONTRATO-FILOLOGICO.md). La integración de análisis automático está pendiente de cualificar el motor común; no se distribuye otro lector.
