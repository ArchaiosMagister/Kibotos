# K07 · Corpus de traducción del cuaderno docente

El profesor ha indicado que su Cuaderno de Griego II contiene el corpus. La extracción se realiza fuera del repositorio sobre el DOCX original privado (no se versionan textos, glosas, traducciones ni el documento). Formato compatible `kibotos/teacher-readings/v1`, con anclas opcionales del párrafo íntegro, referencia canónica múltiple, SHA-256 del texto y del párrafo de origen, offsets UTF-16 y vínculo de extracto con el original. La importación verifica la huella y coteja los extractos antes de mostrar el plan de altas. Se conserva la compatibilidad con los paquetes docentes anteriores sin anclas. Los conflictos con versiones previas no se sobrescriben.

## Inventario de la edición docente recuperada

| Obra | Originales | Candidatos | Contextos | Mixtos | Extractos |
|---|---:|---:|---:|---:|---:|
| Pseudo-Apolodoro, Epítome VII 3–17 | 15 | 15 | 0 | 0 | 0 |
| Lisias, En defensa de la muerte de Eratóstenes 6–26 | 22 | 17 | 5 | 1 | 1 |
| Platón, Protágoras 320c–322d | 11 | 11 | 0 | 0 | 0 |
| Total | 48 | 43 | 5 | 1 | 1 |

El total de importación es 49 fichas; el extracto no se cuenta como otro original. El bloque de Platón 320c–320d se conserva como un solo párrafo con dos referencias. Lisias §17 bis conserva su referencia docente y referencia canónica 17; §§14, 15, 17 bis, 21 y 22 llevan traducción al castellano en el cuaderno y se conservan como contexto excluido de la selección de traducción. §16 tiene un tramo inicial entre corchetes acompañado de traducción; se conserva el original mixto completo y un extracto literal de su tramo no traducido, anclado al original. Los recuentos se hacen por ocurrencias griegas, sin normalización de las lecturas: 2.435 en los originales y 2.172 en los candidatos, incluida una sola vez la parte seleccionable de §16. No se incluyen las traducciones, ejercicios de repaso ni apéndices como textos de examen. Estas decisiones reflejan el cuaderno y no una certificación independiente de las exclusiones oficiales. Mantener separación de cursos: 2027 vigente, 2028 propuesta documental hasta su delimitación efectiva.

## Interfaz

Banco → Más opciones del banco → Importar lecturas docentes. Previsualización de recuentos, alta aditiva, revisión de anclas y protección de originales; filtros por obra y ámbito, acceso del extracto al original, separación entre banco completo y candidatos de traducción. Los textos privados se incorporan sólo al dispositivo por JSON. El repositorio contiene exclusivamente el código, pruebas sintéticas e inventario agregado. Se amplía asimismo el límite de párrafos de Word a 10.000: el cuaderno recuperado contiene 5.211 párrafos XML, superior al límite anterior.

## Próximo paso académico

Cotejo de la edición docente con los testimonios de biblioteca y delimitación oficial exacta; no se modificará el texto docente. Preparar unidades de corpus con identidades y anclas originales, sin contar extractos por duplicado. Anotar morfología y sintaxis por ocurrencia, no por forma aislada. Separar propuestas, ratificaciones docentes, paradigmas atestiguados y etimologías documentadas. No generar solucionarios ni incorporar fuentes privadas a la publicación.

Prueba de interfaz sintética: importación revisada, original mixto y extracto, filtro de traducción, vuelta al original, traslado al examen e importación repetida sin altas. Primera ejecución de K07a: 90/90 unitarias; se detectó y corrigió un paréntesis sobrante en el nuevo filtro de procedencia antes de certificar el paquete.

## K07b · Inventario por ocurrencia y concordancia literal

Se utiliza el almacén de análisis existente (sin nueva base de datos ni segundo motor léxico). La capa teacher:original distingue los párrafos del cuaderno de las ediciones TEI; identidad de unidad por URN canónica, SHA-256 del documento, clave docente y capa, versión por huella del texto y tokenizador. La clave docente distingue §17 y §17 bis. Cada ocurrencia se identifica por versión de unidad y offsets UTF-16 exactos. El extracto §16 se proyecta sobre las ocurrencias del original íntegro: ningún token nuevo y ningún doble recuento. Los ámbitos de traducción se calculan como unión de identidades. Se comprueba la huella de cada pasaje, el original, los extremos de palabra y la correspondencia literal. Las lecturas antiguas sin anclas o extractos sin padre se muestran como excluidas, no se alinean por intuición. Léxico muestra inventario y frecuencias de formas NFC (no lemas), concordancia contextual marcada, filtros de traducción y registro explícito de unidades en IndexedDB. No hay análisis automático, soluciones, glosas inventadas, ratificaciones ni integración ficticia de Lexicon Classicum. El formato de análisis existente admite esta capa y permite transportar las unidades en copias privadas. Pendiente cotejo con las ediciones y motor léxico común.

Cotejo local de K07b con el archivo privado recuperado: 5.211 párrafos XML recorridos; 49/49 lecturas con coincidencia literal y huella correcta; 48 unidades; 2.435 ocurrencias originales y 2.172 de traducción, 1.196 formas NFC totales y 1.080 de traducción. Reparto original/traducción: Pseudo-Apolodoro 692/692, Lisias 1.075/812, Platón 668/668. Se prepara copia privada analysis-backup/v1 con 48 unidades y sin trabajos, resultados ni revisiones. El primer test unitario de K07b se corrige para señalar explícitamente la primera ocurrencia repetida de ὁ en la fixture; el requisito de selección exacta se mantiene. Se amplía la prueba de navegador para comprobar concordancias y registro idempotente, persistencia tras recarga y ausencia de modificaciones del banco o examen. El cotejo externo de variantes queda pendiente; no se certifica una edición distinta a partir de las huellas del cuaderno.

## K07c · Cotejo de testimonios

Léxico → Cotejar ediciones. Se emplean únicamente los XML verificados ya incluidos en Biblioteca (Frazer, Lamb, Burnet). Reúne referencias que comparten un mismo testimonio (§17 y §17 bis) y respeta las marcas Stephanus del párrafo 320c–d. El algoritmo de alineamiento ya existente sólo vincula parejas forzadas en todos los alineamientos monótonos óptimos; las variantes NFC, apóstrofo y mayúsculas se distinguen de coincidencia literal. Las diferencias de acentuación, omisiones, ambigüedades o lecturas de edición quedan sin ancla segura. No se asigna correspondencia a una referencia ausente, repetida, desordenada o con límites no explícitos. El resultado distingue palabras del cuaderno y de la edición, con anclas y SHA-256, y se puede exportar privadamente. No se modifica la ficha original ni se transfieren etiquetas o morfología. El usuario puede descargar las ediciones en Biblioteca para trabajar sin red. La comprobación de cada diferencia textual y la resolución académica de ámbitos oficiales permanecen separadas.

### Resultado preliminar sobre la edición docente real

Se ha recuperado el paquete privado de 49 fichas y leído los tres XML fijados en Biblioteca; comprobación independiente de la extracción (173, 50 y 265 pasajes respectivamente en la biblioteca completa) y reproducción del alineamiento forzado por referencia. No se suben al repositorio textos, pares individuales ni glosas del cuaderno. Los resultados son de cotejo por secuencia y no equivalen a revisión morfológica, prueba de la interfaz sobre el documento privado ni certificación oficial. 47 componentes de referencia; 48 originales (dos párrafos de §17, dos referencias de Platón 320c–d), sin referencias ausentes o repetidas.

| Autor | Ocurrencias docente | Ancladas | Sin ancla | Traducción | Traducción ancladas | Traducción sin ancla |
|---|---:|---:|---:|---:|---:|---:|
| Pseudo-Apolodoro (Frazer) | 692 | 685 | 7 | 692 | 685 | 7 |
| Lisias (Lamb) | 1.075 | 934 | 141 | 812 | 725 | 87 |
| Platón (Burnet) | 668 | 596 | 72 | 668 | 596 | 72 |
| Total | 2.435 | 2.215 | 220 | 2.172 | 2.006 | 166 |

2.182 coincidencias literales y 33 normalizadas (NFC/apóstrofo) del conjunto completo. Las ediciones aportan 2.503 ocurrencias, 288 sin ancla recíproca. No se considera que las diferencias sean erratas: pueden reflejar cortes de referencia, omisiones, variantes de edición o ambigüedad. Especialmente en Lisias y Platón debe revisarse la delimitación de los pasajes antes de transferir análisis de fuentes anotadas; siguiente etapa: candidatos de correspondencia entre referencias contiguas, sin alterar los anclajes seguros y con revisión docente, y después integración efectiva del motor común de Lexicon Classicum. K07b 94/94 unitarias y K07c 96/96 unitarias. Se añade recorrido real de Biblioteca con tres XML, §17 separado y 320c–d compuesto, más un token artificial sólo en el fixture para comprobar las discrepancias, exportación y preservación del banco. Validación de navegador pendiente.

## K08a · Capa de propuestas morfológicas

K07c validada: 96/96 unitarias, 104/104 navegador (cfca0e2). Se añade la cadena estricta cuaderno → testimonio TEI → nodo GLAUx. Sólo se proyectan parejas forzadas en ambos cotejos, literales o NFC/apóstrofo; las de caja, referencias no explícitas y nodos artificiales se excluyen. Se guardan anclas exactas, original del lema/postag, origen manual/auto, revisión y licencia, en el almacén de análisis existente (external-morphology). El punto de cálculo incluye las unidades de referencia compartidas para evitar sobrescribir un resultado al cambiar el corpus. No se asigna enunciado escolar, traducción, selección de Eulexis ni ratificación. Las 166 correspondencias textuales pendientes siguen separadas; no se transfiere anotación a partir de coincidencia aislada. Lexicon Classicum público 1b675d14d7f633f537ee0174e5fd812d15330d7f sigue en 1.0.0 y su contrato declara carencias de selección contextual. Se mantiene la barrera hasta disponer del paquete privado consolidado y su paridad. No se integra una segunda lematización. Pendiente interfaz, pruebas de navegador y producción privada.

### K08b · Consulta e incorporación privada

Léxico → Morfología del corpus. Inventario por ocurrencia, ámbito de traducción, autor, forma/lema de origen y pendientes; selección de XML de las fuentes fijadas, previsualización, confirmación y escritura idempotente en el almacén de análisis. Se conservan las etiquetas de nueve posiciones y se muestran únicamente los rasgos conocidos, sin crear un enunciado escolar. Se agrupan las propuestas repetidas de una misma fuente/nodo; las divergencias se indican, no se elige una automáticamente. No se alteran glosarios, fichas, examen o decisiones docentes. La copia de análisis existente permite conservarlas; la restauración comprueba anclas y huellas bibliográficas. La interfaz distingue manual de origen y automática, nunca manual del profesor. Pendiente importación real y validación de navegador.

K08b: 98/98 unitarias superadas (997cf5c). Se añade recorrido con XML sintético y pasaje TEI real, huella de blob verificada, corrupción rechazada, revisión previa a la escritura, consulta de fuente manual y ocurrencia pendiente, importación idempotente y reapertura de IndexedDB. El fixture no pretende reproducir las etiquetas del texto real. Se verifica además que el banco y los documentos académicos sean exactamente los mismos al terminar.
