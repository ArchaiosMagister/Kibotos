# Fuentes, dependencias y datos docentes

## Distribución y procedencia

- Los seis originales TEI incluidos conservan sus cabeceras, ediciones, atribuciones y licencias CC BY-SA 4.0. El catálogo distingue las ediciones Perseus y First1KGreek; ver README y data/catalog.json. Los pasajes extraídos identifican la fuente y la transformación de presentación. No constituyen una edición crítica ni una certificación filológica.
- Los archivos de cotejo AGDT/GLAUx se adquieren por referencia a sus fuentes y revisiones fijadas; no se distribuyen sus corpus anotados íntegros.
- El repertorio léxico procede del repositorio docente GeneradorExamenes (commit 4e6115ea9dce3753ce4fae6b77e7014f5ead2207). Véase data/lexicon.json y su procedencia. No se convierte el repertorio general en vocabulario exigible ni se afirma una programación completa.
- JSZip 3.10.2: distribución de navegador sin modificaciones, cotejada íntegramente con el blob upstream cf35e3c945d9600ce6795552eca87eac570b8ec2; sus avisos y los de las dependencias de navegador están en vendor/THIRD-PARTY-NOTICES.txt. Se conserva la licencia dual original; se emplea la alternativa MIT. Gentium Book Plus: fonts/OFL.txt.
- Las licencias de terceros no constituyen una licencia general del código docente. El titular decidirá si quiere establecer una licencia de redistribución general. No se añade ni se presume aquí ninguna.
- Los inventarios PAU incluyen referencias documentales. No se incluyen los archivos privados del profesor, sus cuadernos, copias, transcripciones privadas ni solucionarios.

## Privacidad y funcionamiento local

La primera versión local no requiere cuenta, no tiene sincronización Dropbox ni envía los textos propios o el historial a un servicio de análisis. El banco, borradores guardados e historial se conservan en localStorage; los diarios y las anotaciones, en IndexedDB; las ediciones descargadas, en Cache Storage. El navegador puede eliminar datos por cuota, configuración o limpieza del sitio. El espacio está ligado al origen del sitio y al perfil del navegador; no se comparte automáticamente entre dispositivos. Las copias académicas y las copias de análisis son independientes y contienen datos docentes privados: guárdalas fuera del navegador, no las subas al repositorio público. La copia académica no incluye los PDF originales ni las ediciones de la caché. Los ZIP no se cifran automáticamente.

La consulta de ediciones y anotaciones externas, la comprobación de actualización y los enlaces externos realizan solicitudes a sus servidores respectivos. Los recursos de la aplicación funcionan tras completar la instalación offline. Las ediciones se descargan expresamente al abrirlas desde Biblioteca y quedan disponibles sin conexión si el navegador admite conservarlas; las seis alojadas en el sitio ya no se precargan. El bloqueo entre pestañas utiliza Web Locks: si el navegador no ofrece esta capacidad, el banco y los exámenes se abren en sólo lectura. No se garantiza la compatibilidad de una instalación antigua sin bloqueo ni de motores no probados. Para cambiar el origen de alojamiento o dispositivo, exporta y restaura ambas copias. No alojar simultáneamente dos instancias docentes distintas de Kibotos en rutas del mismo origen, pues comparten las claves locales del espacio.

No hay corrección automática ni solucionarios. Los modelos docentes y las anotaciones propuestas requieren revisión del profesor. El modelo PAU 2028 sigue siendo una propuesta documental y el archivo nacional y Lexicon están aplazados.

## Dropbox (opcional, manual)

Kibotos sólo envía una copia académica privada a la cuenta Dropbox que el docente vincule expresamente. No se incluyen credenciales, análisis externos, originales DOCX/PDF ni las obras descargadas de Biblioteca. Sí incluye los textos docentes incorporados al banco, marcas, glosas y documentos académicos: sincronizar supone transferir esos contenidos a Dropbox. Se utiliza una aplicación propia App folder, con permisos files.content.read/write y OAuth PKCE; no se usa un secreto de aplicación. El token de actualización se conserva localmente bajo una clave específica de Kibotos, no en archivos de copia. En GitHub Pages los proyectos del mismo dominio comparten origen de navegador: separar las claves no es una frontera de seguridad entre scripts de ese origen. Se recomienda una aplicación Dropbox separada de Scrinium y mantener el dispositivo protegido; no vincular si no se desea persistir una autorización en él. Desvincular retira la autorización local; revocar el acceso requiere la configuración de Dropbox. No se sincroniza automáticamente ni se publica el material docente en el repositorio.

## Léxico del lector

El motor local de Eulexis y el decodificador de rasgos proceden de Lexicon Classicum, revisión 1b675d14d7f633f537ee0174e5fd812d15330d7f. La distribución incluye la [procedencia del motor](../lexicon-core/vendor/eulexis/PROVENANCE.md) y su [licencia](../lexicon-core/vendor/eulexis/GPL-3.txt). Las tablas se instalan de forma local e independiente del paquete de lecturas.

El paquete privado R2 conserva el inventario histórico, las referencias y las formas de la hoja de 2020–2021. Las glosas en castellano y valenciano y el suplemento son propuestas editoriales generadas con IA. La presencia en el repertorio no determina la exigibilidad. Solo las glosas seleccionadas pasan al documento y a sus copias. Las comprobaciones de PDF se realizan localmente por SHA-256.

## Corpus griego y lectura probabilística

Los 43 extractos públicos proceden de Perseus Digital Library, Tufts University, [canonical-greekLit](https://github.com/PerseusDL/canonical-greekLit/tree/daa9bbe6fd77ade271b9fd90838dddd1edb6ea55), CC BY-SA 4.0. Cada ficha conserva el enlace, editor, identificador y licencia. Se normalizan espacios, se elimina la rúbrica ΣΩ., se separa ἐκπεφεύγοι τὰς y se recuperan entre corchetes las variantes ἀγαθὴ, τὴν y θριξὶν καὶ. Los límites de lectura pueden atravesar secciones. En Lisias 7 y 23 se mantiene el texto de Perseus, sin añadir ἣ ni una negación conjetural. La selección es docente y no constituye una edición oficial. El banco personal sigue siendo independiente.

Morfología de Eulexis (véase lexicon-core/vendor/eulexis/PROVENANCE.md). Cuatro propuestas editoriales identificadas en el lector cubren κατασχεθείς, ἀπώξυνε, ἐκπεφεύγοι y ἐβίβρωσκον. La categoría nominal se estima por lema. Se ponderan los candidatos por coincidencia gráfica, frecuencias, terminación y contexto mediante propagación hacia delante y atrás. La sintaxis estima la probabilidad relativa de cada enlace por categorías, concordancia, distancia y dirección, con suavizado y ajustes de régimen. Se combina con un clasificador de árboles de decisión con potenciación de gradiente que estima enlaces frente a pares negativos muestreados. Las alternativas locales no son árboles completos. Se eligen enlaces sin ciclos y una raíz por segmento. Los pesos locales no miden la exactitud. La puntuación y los cortes pueden dejar construcciones incompletas.

Estadísticas de [UD Ancient Greek Perseus](https://github.com/UniversalDependencies/UD_Ancient_Greek-Perseus/tree/b4bac91d2e3ab80cf7ba8c117d35c1656b345086), conversión del Ancient Greek and Latin Dependency Treebank 2.1, [CC BY-NC-SA 2.5](https://creativecommons.org/licenses/by-nc-sa/2.5/). La capa de predicciones derivada se ofrece bajo esas condiciones, separada del texto. No se distribuye el conjunto de entrenamiento. El cálculo se realiza antes del despliegue. El navegador consulta las propuestas por aparición sin conexión y no las incorpora al examen ni al cuaderno.

Para reproducir el recurso se exporta el resultado de cvReferencePassages con data/catalog.json desde src/library.mjs como tei.json. Ejecutar node scripts/public-corpus.mjs tei.json eulexis-local.json words.json y python3 scripts/corpus-model.py words.json grc_perseus-ud-train.conllu con la revisión citada y scikit-learn 1.8.0.

### Lecturas contextuales de la Epítome

En 7.4 y 7.5 se aplican lecturas editoriales locales después de la inferencia. Se comprueban la referencia, la posición y la forma antes de aplicarlas. El lector identifica estas lecturas y omite el porcentaje estadístico. En particular, ὑπερμεγέθης modifica a ἀνὴρ y ὑπερμεγέθη modifica a πέτρον. La selección no modifica el léxico de Eulexis ni se traslada a otras apariciones.
