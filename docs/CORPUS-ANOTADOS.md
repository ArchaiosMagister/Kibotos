# Inventario preliminar de corpus anotados — K02.7

No se ha incorporado ninguna anotación externa. Este inventario fija fuentes, versiones, alcance conocido y restricciones antes de diseñar un desambiguador o parser propio.

## Primera opción: GLAUx

Repositorio [GLAUx, revisión b077d8f](https://github.com/alekkeersmaekers/glaux/tree/b077d8f6ff429a5c7245954bc16bb7d1d7948823), fichero metadata.txt (blob 5b1d0e9fd23ae2aecb42e3642a141e6c7a1dcda5). Se han comprobado directamente las tres filas TLG y sus fuentes. Referencia bibliográfica: Keersmaekers 2021, [DOI 10.18653/v1/2021.lchange-1.6](https://doi.org/10.18653/v1/2021.lchange-1.6).

| Obra | ID GLAUx | Tokens declarados | Capa manual declarada |
|---|---:|---:|---|
| Anábasis | 405 | 65.201 | NA |
| Biblioteca | 1205 | 31.359 | Perseus Ancient Greek Dependency Treebank |
| Epítome (TLG 0548-002, rotulado Bibliotheca) | 1206 | 9.037 | NA |

Total declarado 105.597 tokens; no equivale al número de palabras griegas del corpus de Kibōtos, pues son unidades de tokenización de otra edición/proceso. Las tres filas indican Perseus y CC BY-SA 4.0 para el **texto**. La licencia de la anotación manual puede ser distinta. El XML GLAUx usa NFD; no trasladar posiciones al texto de Kibōtos sin alineación. Las rutas simples xml/405.xml, xml/1205.xml y xml/1206.xml no se han podido recuperar (404); queda por localizar el fichero real de cada ID y comprobar la capa. No se afirma todavía que todos los parágrafos de la Biblioteca estén anotados manualmente.

## Otros corpus

- [AGDT original](https://github.com/PerseusDL/treebank_data/tree/bf4334f0af5e13d16b04c1cccd6237e683ac6f5f): README declara CC BY-SA 3.0 US para material propio. Prioridad: encontrar el fichero fuente de Apolodoro, su referencia y anotadores.
- [UD Ancient Greek Perseus](https://universaldependencies.org/treebanks/grc_perseus/): la página lista partes de Biblioteca y otros autores del banco; indica CC BY-NC-SA 2.5 para esta conversión. No confundir sus términos con los de AGDT original.
- [Gorman](https://github.com/vgorman1/Greek-Dependency-Trees) y [catálogo Fontes](https://fontes.page/texts/greek-xenophon-anabasis-1-3/): prosa griega anotada; Anábasis I y III indicada por Fontes. El README actual y la [publicación antigua](https://perseids-publications.github.io/gorman-trees/) muestran condiciones distintas; resolver licencia por versión, no redistribuir.
- [PROIEL](https://proiel.github.io/handbook/) y [UD PROIEL](https://universaldependencies.org/treebanks/grc_proiel/): referencia comparativa para sintaxis y morfología, NC-SA y versiones distintas; no usar como capa de distribución sin comprobación.
- [OGA](https://github.com/OperaGraecaAdnotata/OGA) y [Open Greek Corpus](https://opengreek.org/): corpus automáticos/mixtos que conviene inspeccionar. Las capas derivadas de GLAUx o AGDT no se contabilizan como evidencia independiente.

## Siguiente operación técnica

1. Localizar y fijar los ficheros concretos de GLAUx/AGDT para los tres URN (ruta, blob y SHA-256), verificar licencia de texto y anotación.
2. Alinear por referencia canónica y superficie NFC conservando posiciones exactas; comparar diacríticos, contracciones, crasis, elisión, puntuación, divisiones y variantes. No realizar una sustitución de texto para alcanzar coincidencia.
3. Mantener originales de candidatos, lema, rasgos, dependencias, identificadores y alcance; clasificar coincidencia exacta/normalizada, parcial, conflicto o ausente. Comparar por capa de procedencia, no por número de fuentes derivadas.
4. Usar lo anotado como referencia de auditoría o propuesta contextual del motor común, no como una segunda lematización que sustituya a Eulexis ni como una ratificación. Las correcciones del profesor prevalecen. Crear muestra ciega para los fenómenos del repertorio gramatical antes de evaluar cualquier algoritmo propio.

## K03.1 · Ficheros localizados y auditoría de alineación

GLAUx usa el código TLG, no el identificador de su catálogo: xml/0032-006.xml, xml/0548-001.xml y xml/0548-002.xml. Se han verificado las cabeceras, los blobs fijados y las marcas de análisis por oración (manual/auto), así como div_section y las identidades de nodo. El original AGDT se localiza en v2.1/Greek/texts/tlg0548.tlg001.perseus-grc1.1.1.1-1.4.1.tb.xml: 51 oraciones y 1.265 nodos, anotación de Ivanova y Yordanova, edición Frazer 1921; existen oraciones sin subdoc. Ambas fuentes pueden discrepar pese a su relación de derivación. No cuentan como testimonios independientes. Licencia de AGDT CC BY-SA 3.0 US; conservar créditos y separar capas. Los XML externos no se incorporan a Git, ni se publican en los artefactos.

La auditoría fija y verifica cada blob Git (SHA-1) y SHA-256 de los bytes. Reutiliza el lector TEI y tokenizador existente. Alineación monótona por referencia canónica, únicamente pares forzados en todas las soluciones óptimas; NFC y variantes de apóstrofo se distinguen de coincidencia literal, el cambio de caja tiene categoría propia. No se eliminan diacríticos ni se atribuyen referencias a nodos sin ellas. Los aparatos y referencias editoriales no se proyectan al texto principal. Cada coincidencia se valida con rango UTF-16 literal. Se cuentan dependencias con dos extremos anclados, casos ambiguos/ausentes y desacuerdos de lema, etiqueta, relación y cabeza en el solapamiento AGDT/GLAUx. Los resultados son diagnósticos, no exactitud del motor ni ratificaciones. Pendiente ejecución integral.

### Primer cotejo de los cuatro XML (v1)

| Obra | Tokens griegos locales | Alineados | Sin ancla inequívoca | Nodos XML GLAUx |
|---|---:|---:|---:|---:|
| Anábasis | 56.504 | 56.209 | 295 | 65.763 |
| Biblioteca | 26.973 | 26.935 | 38 | 31.627 |
| Epítome | 7.564 | 7.501 | 63 | 9.130 |
| Total | 91.041 | 90.645 | 396 | 106.520 |

99,565 % de cobertura de ocurrencias del texto principal; cuatro coincidencias sólo de caja, 1.062 anclas de oraciones marcadas manual por GLAUx y 89.583 de auto. Los 106.520 nodos efectivos no coinciden con 105.597 tokens declarados en metadata.txt: se preservan ambas cifras y no se confunden con palabras griegas. 82.634 dependencias con dos extremos anclados (no auditadas lingüísticamente), 5.665 raíces, 2.342 cabezas sin ancla y cuatro enlaces con variante de caja. 397 nodos léxicos en referencias sólo editoriales, separados. AGDT v1: 857 palabras ancladas; 55 sin subdoc y 142 en referencias expresas abreviadas 1.2.2-3/1.2.6-7. En 854 ocurrencias comunes, 809 lemas NFC iguales, 671 etiquetas iguales, 783 relaciones iguales; 705 cabezas iguales de 771 comparables. No son métricas de exactitud ni fuentes independientes.

Método y resultados exactos en data/annotation-audit-k03-1-preliminary.json: cotejo directo de los XML completos recuperados y blobs fijados, con las funciones del repositorio y un adaptador DOM temporal, comprobando cada ancla literal. Sin SHA-256 independiente de bytes ni certificación de la matriz Chromium/WebKit en esta operación. En v2 se resuelven rangos expresos completos/abreviados sobre las referencias canónicas de la edición, con bloques disjuntos y restricción de cada nodo a su ámbito. No asignar referencias a las 55 palabras sin subdoc ni atravesar capas editoriales. Repetir auditoría v2 antes de considerar sus cifras definitivas.

### Cotejo v2 de Biblioteca

GLAUx conserva sus 26.935 anclas en los 209 parágrafos. AGDT mejora de 857 a 997 anclas en 20 referencias, con 1.011 nodos léxicos de ámbito expresamente identificable; quedan 14 sin correspondencia inequívoca y 55 sin subdoc. Los dos bloques 1.2.2–1.2.3 y 1.2.6–1.2.7 arrojan 61/62 y 88/88 coincidencias locales. Ninguna referencia abreviada queda fuera, ninguna ancla local se repite. En el solapamiento de 994 ocurrencias, se detectan 51 diferencias de lema, 211 de etiqueta morfológica, 73 de relación sintáctica y 68 de cabeza entre 844 comparables. Los recuentos se refieren a igualdad de etiquetas de origen, no a aciertos o errores filológicos. Se conserva data/annotation-audit-k03-1b-preliminary.json; no se incorporan las anotaciones. Pendiente auditoría v2 integral Chromium/WebKit con comprobación byte a byte; GLAUx Anábasis y Epítome no se han vuelto a procesar en esta comprobación específica de Biblioteca.

## K03.3a · Cotejos privados consultables sin Lexicon

Biblioteca > Cotejar anotaciones: seleccionar edición y una de las fuentes fijadas, descargar el XML de origen y cargarlo localmente. Se comprueba blob Git exacto y SHA-256, documento y URN; se usa el alineador existente. No hay descarga automática ni redistribución de XML externos, no hay motor alternativo. Cada ancla literal se guarda por unidad, con identidad de nodo, análisis manual/auto de la fuente, lema y etiqueta originales, dependencia y estado del núcleo (anclado/raíz/no resuelto). Las referencias de origen que abarcan varios parágrafos se conservan; no se proyectan palabras sin ancla. El resultado tiene estado automático de comparación, no auditado ni ratificado. Repetir el mismo cotejo reutiliza el cálculo, y un conflicto no sobrescribe resultados. Consulta desde un único parágrafo de Biblioteca; no se agregan etiquetas a las fichas ni se cambian glosarios/exámenes. Se incorporan pruebas con fuente sintética y original canónico. La auditoría integral y el rendimiento real en iPad siguen pendientes; la importación de los cuatro XML de producción deberá realizarse localmente, respetando las licencias. No existe aún análisis docente generado por estas fuentes.

## K08a · Fuentes para el corpus docente CV

GLAUx b077d8f6ff429a5c7245954bc16bb7d1d7948823: metadatos TLG 0548-002 (ID 1206, 9.037 declarados, 9.130 nodos efectivos, auto), 0540-001 (ID 324, 2.829 declarados, 2.859 nodos efectivos, manual de Vanessa Gorman), 0059-022 (ID 382, 21.367 declarados, 21.850 nodos efectivos, auto). Ficheros y blobs exactos en teacherFiles de data/annotated-source-inventory.json, separados de los cuatro ficheros de la auditoría histórica. En el Protágoras se usa div_stephanus_section, no div_section ni la división de página. Los 693, 1.085 y 742 nodos léxicos respectivos del ámbito canónico no son ocurrencias docentes ni cobertura. El texto se declara CC BY-SA 4.0 en metadata; la capa Gorman tiene condiciones propias NC-SA según README GLAUx. Se conservan atribuciones y no se publican XML ni análisis derivados. Importación de XML local con verificación de blob y SHA-256; sin DTD/entidades. La anotación externa nunca selecciona un candidato de Lexicon o ratifica un lema.
