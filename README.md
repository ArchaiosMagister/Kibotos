# Κιβωτός · Kibotos

Banco de textos griegos y creador de exámenes **Δοκιμαστής (Dokimastes)**, aplicación hermana de Scrinium. La web pública está en fase de aceptación docente. RC3 prepara una identidad visual helénica sin cambios de funcionalidad, sobre la base de RC2 (banco vacío, descargas voluntarias y controles PAU retirados). No es una certificación física ni una autorización para usar datos reales sin copia previa.

## Ejecutar

Node 22+: `npm test`. Para probar la interfaz: `python3 -m http.server 8123` y abrir http://localhost:8123/. No se debe abrir mediante file:// (módulos ES y PWA requieren un servidor).

CI comprueba el empaquetado con `site/`, instrucciones de prueba e inventario SHA-256. La publicación de main en GitHub Pages exige superar unitarias y navegador, y verifica después todos los recursos publicados. Véase [prueba del candidato](docs/PRUEBA-CANDIDATO.md).

## Alcance y fuentes

- Scrinium, commit 9a1e69f21904d8ec9a6927d323c3a410848c8433: arquitectura de banco, copias independientes de pasajes, A/B, versiones e historial de usos. El motor y el corpus latinos permanecen intactos. Se adapta el modelo de colecciones de `app/bank-collections-model.js` a un espacio de nombres propio.
- GeneradorExamenes: referencia técnica histórica. K05 retira los repertorios de Griego I de la distribución; ningún vocabulario de primero se considera exigible en Griego II.
- Perseus, commit daa9bbe6fd77ade271b9fd90838dddd1edb6ea55, catálogo ampliado a 34 ediciones Perseus, auditadas en dos motores; seis originales TEI íntegros conservados localmente (incluidas las tres obras prioritarias). Cada edición descargada requiere licencia explícita CC BY-SA 4.0 en su cabecera TEI. Atribución: Perseus Digital Library, Tufts University, [proyecto](https://www.perseus.tufts.edu/), [repositorio fuente](https://github.com/PerseusDL/canonical-greekLit/tree/daa9bbe6fd77ade271b9fd90838dddd1edb6ea55). La extracción modifica únicamente presentación y excluye aparato/notas; no es una edición crítica ni una certificación filológica. Los originales conservan sus licencias; ofrecer correcciones a Perseus.
- First1KGreek, commit ed91552c52530c8f5a3ddf2dd767e899372a804c: Esopo (Halm y Chambry) y Pseudo-Luciano (Jacobitz), licencia CC BY-SA 4.0 en cabeceras TEI. Atribución Open Greek and Latin / [First1KGreek](https://github.com/OpenGreekAndLatin/First1KGreek/tree/ed91552c52530c8f5a3ddf2dd767e899372a804c), edición y URL individual; conservar licencia y reconocer la extracción de texto. No se confunden ediciones del mismo autor.
- Δοκιμαστής: LSJ, δοκιμαστής, examinador, Lisias 26.16 y Platón Leyes 802b. https://atlas.perseus.tufts.edu/dictionaries/entry/urn%3Acite2%3Ascaife-viewer%3Adictionaries.v1%3Alsj-n27864/

[Fuentes, dependencias y privacidad](docs/FUENTES-Y-PRIVACIDAD.md) · [Avisos de terceros](vendor/THIRD-PARTY-NOTICES.txt).

## Estado de desarrollo

Cuadernos, historial, buscador gramatical y perfiles de Δοκιμαστής operativos en la rama de desarrollo. Se prepara el cierre de recuperación, exportaciones y estabilidad local; véase [alcance y criterios de publicación](docs/ESTABILIDAD-Y-PUBLICACION.md). El archivo PAU nacional y Lexicon/Eulexis están aplazados; Dropbox pendiente. El perfil CV 2027 se distingue de las plantillas docentes editables y la propuesta 2028, que no está habilitada. No hay solucionarios ni autocorrección.

K01: DOCX nativo mediante OpenXML y JSZip reutilizado de Scrinium (MIT/GPL, licencia en la cabecera de vendor/jszip.min.js). Gentium Book Plus (SIL OFL) reutilizada de GeneradorExamenes. La exportación PDF emplea impresión del navegador. La consulta de listas y generación de étimos de Griego I se retiran en K05. Se conservan las glosas manuales; el léxico del corpus de Griego II y Lexicon se incorporarán después de su cotejo.

## K02 — PAU valenciana de Griego II

Modelo docente en el editor ordinario. El modelo PAU CV 2027 se conserva en los borradores ya existentes e importados, con puntuación y optatividad estructuradas. K05 recupera la creación de nuevas simulaciones desde el selector, sin activar la propuesta 2028. La propuesta PAU 2028 permanece documental. La biblioteca incluye 37 ediciones catalogadas (6 locales; 37 auditadas en K02.5); el importador de lecturas vigentes incorpora referencias de Perseus, no transcripciones de convocatorias ni extractos ratificados. Véase [documentación PAU](docs/PAU-GRIEGO-II.md). No se incluyen los archivos docentes privados.

Corpus prioritario íntegro de Apolodoro y Jenofonte, jerarquía canónica y aparato editorial separado. [Contrato filológico y criterios de aceptación](docs/CONTRATO-FILOLOGICO.md). La integración de análisis automático está pendiente de cualificar el motor común; no se distribuye otro lector.

## K05 — Griego II exclusivamente

[Alcance y plan de equiparación](docs/K05-GRIEGO-II.md). La aplicación no crea ni recupera como activos documentos de Griego I. Los formatos anteriores permanecen legibles y exportables: ningún documento docente se elimina ni se reasigna de curso automáticamente. El corpus obligatorio valenciano es prioritario; el archivo histórico PAU queda para la fase final como relación documental de apariciones y preguntas, no como banco nacional prioritario.

## K06a — almacenamiento académico

[Fundación IndexedDB y requisitos de corte](docs/K06-ALMACENAMIENTO.md). Módulos independientes bajo prueba; la migración del editor activo aún no se habilita. Se conserva localStorage y el esquema de intercambio anterior.
