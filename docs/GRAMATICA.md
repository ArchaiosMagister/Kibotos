# K04.1 · Buscador gramatical de Kibōtos

Referencia funcional: Scrinium, revisión 9a1e69f21904d8ec9a6927d323c3a410848c8433, README (etiquetas confirmadas, propuestas opcionales, familias, términos en cualquier orden, filtros y lector). No se traslada el analizador latino al griego. Lexicon sigue aplazado.

El repertorio provisional contiene 127 conceptos en cinco familias. Se añaden cuatro conceptos generales — Aoristo, Participio, Infinitivo y Voz medio-pasiva — para poder localizar rasgos expresamente etiquetados sin inventar subtipos o decidir entre media y pasiva. No es una programación ni una lista de exclusiones PAU. El buscador filtra las etiquetas del banco y, opcionalmente, las propuestas procedentes de cotejos externos guardados, manteniendo las dos capas separadas. Un legado sin estado se muestra como registrado, no como ratificación nueva. Las evidencias PAU de primera pasada permanecen pendientes. Una posición ambigua antigua se muestra sin ancla; no se escoge una ocurrencia arbitraria.

## Proyección conservadora de fuentes

Se interpreta la estructura de nueve posiciones de AGDT: categoría, persona, número, tiempo, modo, voz, género, caso, grado. Fuente comprobada: [TAGSETS.xml](https://github.com/PerseusDL/treebank_data/blob/bf4334f0af5e13d16b04c1cccd6237e683ac6f5f/v2.1/Greek/TAGSETS.xml), blob 8ad9c61c24d1d5dff7a19d6ec4b526a204dc87fc. GLAUx declara una estructura basada en esas directrices; la aplicación no convierte sus anotaciones en enunciados escolares ni genera lemas nuevos. Rasgos generales y específicos de formas no personales pueden coexistir. No se asigna aoristo sigmático/temático por un simple postag, ni se confunde e (medio-pasiva) con m o p.

Las primeras reglas sintácticas son **propuestas**: nominativo sujeto/atributo y acusativo objeto directo según relación, caso y núcleo verbal; aposición; preposición y caso de dependiente. Exigen ambos extremos alineados sin ambigüedad, misma unidad y oración, y huella de edición. No proyectan dependencias sin ancla, ni desde variantes sólo de caja; tampoco identifican por sí solas genitivo absoluto, tipos de subordinadas o funciones semánticas. Un resultado sin evidencia no indica ausencia de construcción. Las propuestas se calculan sobre las anotaciones existentes en una lectura por cursor del almacén, sin copiar todos los resultados ni crear otra base o motor.

Las ratificaciones explícitas conservan fragmento principal, rangos discontinuos, fuente, regla y revisión; se valida cada segmento literal. Las anotaciones de origen no se modifican. Ninguna búsqueda o copia a examen ratifica un análisis.

## K04.1b · Uso docente

El selector compartido se abre desde Banco, Biblioteca o Δοκιμαστής. Buscar conceptos por palabras sin orden/tildes, añadir varios y elegir todos/alguno; ámbito Banco, Corpus anotado o ambos. Propuestas pendientes desactivadas por defecto; filtros de autor, obra, procedencia, comunidad, año, convocatoria, dificultad, texto, solo traducción y excluir usados. Resultados por páginas y vista íntegra con resaltado literal. Guardar un pasaje del corpus o usarlo como A/B verifica de nuevo su edición y texto; no añade etiquetas automáticamente. Confirmar una propuesta concreta exige una acción separada y guarda la ficha con rangos y procedencia. No modifica la capa de anotación externa. En el editor de fichas se distinguen los estados de etiquetas antiguas y de primera pasada, y solo se ratifica una evidencia al guardar la ficha. Las anotaciones sin ancla inequívoca no se ratifican automáticamente.

## K04.1c · Auditoría con corpus reales

Se amplía la auditoría reproducible a los cuatro XML de origen completos: preparación de cotejos, escritura en IndexedDB, reimportación idempotente, escaneo de propuestas de todos los conceptos y consulta real de duales; comprobar que no se inventen genitivos absolutos. Solo se publica estadística, no payloads ni XML de terceros. La importación directa por fuente utiliza una transacción con lecturas por identidad, sin exportar ni copiar la base completa; se conserva el camino de validación estricto para copias JSON. Si el respaldo total excede el límite de importación, se evita generar un archivo irrecuperable; queda pendiente la exportación fragmentada. La prueba se ejecuta en datos aislados de CI, nunca en el almacén del profesor.

### Resultado de la auditoría de producción (K04.1c)

Ejecución 49382868514, job 151985940855, commit 2cc00eed103567e91ee569f4c69c578e4ac5e486: 2/2 Chromium/WebKit, matrices completas idénticas. Los cuatro XML se descargaron y verificaron por blob y SHA-256. En una base aislada se guardaron 1.839 unidades, 1.859 resultados de cotejo y ninguna revisión; repetir cada importación no duplicó resultados. 86.715 propuestas de 37 conceptos con anclas literales (53.617 Anábasis GLAUx, 25.122 Biblioteca GLAUx, 7.196 Epítome GLAUx, 780 AGDT). Un mismo token puede aportar varios rasgos y testimonios: no son construcciones únicas. La consulta de dual devolvió 22 unidades; no se proyectó ningún genitivo absoluto. El resto del repertorio queda accesible mediante evidencias registradas manualmente o reglas futuras comprobadas. Los resultados automáticos guardados ocupan 98.689.419 bytes serializados sin contar las otras tablas ni estructura del respaldo; priorizar respaldo fragmentado antes de ampliar corpus. Estadísticas en data/grammar-audit-k04-1c.json. No se han importado datos de producción a la base del profesor ni ratificado propuestas.


## K04.5a · Propuestas de sintaxis compleja (agdt-explicit-2)

Fuente fijada: [AGDT, directrices griegas, §§ 3.2–3.13, 4.1.8–4.1.11](https://github.com/PerseusDL/treebank_data/blob/bf4334f0af5e13d16b04c1cccd6237e683ac6f5f/AGDT2/guidelines/Greek_guidelines.md); [GLAUx, descripción de la anotación](https://github.com/alekkeersmaekers/glaux/blob/b077d8f6ff429a5c7245954bc16bb7d1d7948823/README.md). GLAUx sigue aproximadamente esas directrices; una coincidencia estructural no es análisis filológico certificado.

| Concepto | Condición positiva |
|---|---|
| Genitivo absoluto | Participio genitivo ADV dependiente de verbo finito; sujeto genitivo explícito SBJ del propio participio, concordante |
| Participio concertado | ADV unido a verbo finito y controlador explícito único (SBJ nominativo u OBJ acusativo) del mismo gobernador, concordante |
| Participio atributivo | ATR dependiente de nominal concordante |
| Participio sustantivado | Artículo concordante dependiente del participio y función nominal SBJ/OBJ |
| Participio predicativo / completivo | OCOMP acusativo con controlador OBJ explícito concordante; también completivo OBJ con sujeto acusativo propio |
| Infinitivo articular | Artículo neutro singular ATR dependiente del infinitivo |
| Acusativo con infinitivo / no concertado | Infinitivo SBJ/OBJ del verbo finito, sujeto acusativo explícito SBJ del infinitivo |
| Relativa | Verbo finito ATR del antecedente nominal y relativo dependiente que concuerda en género/número |
| Completiva, temporal, causal, final, condicional y consecutiva | Enlace AuxC con gobernador finito y función de subordinada, lema restringido y modo cuando procede; consecutiva de infinitivo sólo con ὥστε y ADV |

17 conceptos ya existentes reciben reglas nuevas, sin alterar la taxonomía. Se exige coincidencia inequívoca de todos los extremos, identidad de oración y unidad, exclusión de nodos artificiales y de posiciones duplicadas; las reglas complejas no despojan sufijos de coordinación para fingir dependencias directas. No se asignan valores temporal, causal, final, etc., a un participio únicamente por su tiempo o contexto superficial. No se decide infinitivo concertado por falta de sujeto explícito; tampoco se clasifican ἐπεί, ἐπειδή o ὡς por mero lema, ni se presuponen subtipos de condicional. La restricción reduce cobertura deliberadamente. Se mantienen los identificadores de reglas anteriores para sus propuestas existentes; no hay nueva base, importación de anotaciones ni lematizador. 

Auditoría: las matrices de producción vuelven a verificar los cuatro XML y los rangos, cuentan propuestas y unidades por concepto, separan manual/auto y generan un índice limitado de revisión por fuente y concepto (referencias y posiciones, no XML ni texto copiado). Para AGDT se contrastan los rótulos semánticos SG originales cuando aportan información pertinente; se conservan acuerdo, discrepancia y no disponible. El SG se lee sólo en el navegador de auditoría, no altera las capas guardadas; no es una muestra independiente ni una estimación de precisión. El genitivo absoluto y el acusativo con infinitivo no reciben una equivalencia SG directa que no existe en el rótulo. El índice es una primera selección determinista, no una muestra aleatoria. Pruebas sintéticas positivas y negativas; pendiente el resultado de CI y el cotejo filológico de candidatos reales.

K04.5b: el recorrido de navegador adicional emplea el pasaje público de Biblioteca 1.3.2 (ἀποθανούσης … Εὐρυδίκης … κατῆλθεν) y un grafo sintético mínimo. Comprueba anclaje y resaltado de los tres segmentos, exclusión inicial de propuestas, ratificación expresa y preservación de la edición y la capa de cotejo. No se distribuye XML anotado de terceros. La prueba comprueba comportamiento, no exactitud del corpus.


## K04.6a · Capa semántica de AGDT
El cotejo K04.5 queda validado en 49389697338 (biblioteca y anotaciones; Chromium/WebKit), 49389917104 y 49389930274 (unitarias y navegación). 1.839 unidades, 1.859 resultados, sin revisiones. 213 unidades propuestas para genitivo absoluto, 673 participio concertado, 345 atributivo, 286 AcI, 224 relativa. En el pequeño tramo AGDT, las 52 propuestas con correspondencia SG según la auditoría previa concuerdan; no es una muestra independiente ni una métrica de precisión. El participio predicativo OCOMP no produjo resultados en la matriz; no se inventan casos.

La importación AGDT conserva los rótulos `sg` explícitos del XML de origen en un resultado separado, `external-semantics` (agdt-sg-1), sin tocar identidades ni payloads de `external-alignment`. Se valida el XML por blob como antes, y se vincula cada etiqueta por identidad oración:nodo, no por lema. No se asigna SG a GLAUx. Se conservan las dependencias y procedencia exactas, y la escritura de ambas capas se realiza en una sola transacción. Las copias anteriores siguen siendo legibles; volver a importar el mismo XML original añade únicamente la capa semántica faltante.

Proyección agdt-sg-projection-1: `adj crc tmp/cau/fnl/cnc/cnd` + participio ADV y gobernador finito (valores temporal, causal, final, concesivo, condicional); `dpd vrb unc fnl/cns` + infinitivo y dependencia verbal (final/consecutivo); `dpn adv_cls tmp/cau/fnl/cnd/cns/cnc` + verbo finito ADV (subordinadas); `dpn sbs_cls stt` + verbo finito SBJ/OBJ (completiva). Todos los extremos deben estar en la misma oración y unidad, con anclas inequívocas. Se omiten valores no identificados, nodos artificiales y enlaces no resueltos. Etiqueta SG original visible y conservada al ratificar explícitamente. Las 14 categorías tienen soporte de regla; sólo las presentes en el tramo anotado podrán ofrecer resultados. Un valor SG no prueba ausencia de otros. No se proyectan rasgos morfológicos duplicados desde esta capa. El contraste AGDT y GLAUx no constituye evidencia independiente.

Auditoría ampliada: reimportación idempotente, consulta semántica opt-in, recuperación ZIP y equivalencia de resultados tras restauración. Pendiente ejecución de CI. No se distribuye el XML anotado ni se integra Lexicon.
