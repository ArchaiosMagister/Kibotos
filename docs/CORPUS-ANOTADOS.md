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
