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
