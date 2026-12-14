# Primera publicación funcional y estable · alcance propuesto

Estado al cierre de K04.10c. Desarrollo en `develop/k01-base-griega`, PR #1 en borrador. Sin autorización de publicación.

## Alcance local de 1.0

- Banco y biblioteca con 37 ediciones, seis incluidas sin conexión; corpus prioritarios completos, ediciones/procedencias separadas.
- Buscador gramatical con etiquetas docentes y propuestas contrastadas explícitamente diferenciadas.
- Δοκιμαστής: plantillas editables, perfil docente y PAU CV 2027, A/B, selección de banco, edición/glosario, regeneración limitada a evidencias revisadas, bloqueos y exportación. No se certifica una programación completa ni el modelo futuro PAU 2028.
- Cuadernos: tarjetas, diario, revisión acumulativa asistida, usos, importaciones y exportaciones.
- Historial académico separado, copias de documentos exactos, respaldo y restauración académica conjunta, ZIP independiente de análisis. Sin soluciones ni autocorrección.

Quedan aplazados por decisión docente el archivo nacional PAU y Lexicon. No añadir nuevos corpus ni funcionalidades de análisis antes del cierre. Se propone que Dropbox sea una fase separada si el profesor acepta una primera versión local. Si exige sincronización antes de publicar, es un criterio adicional y no se debe llamar estable entre dispositivos hasta validarla. No reutilizar credenciales o espacio de Scrinium sin autorización.

## Tres paquetes de cierre, no estimación temporal

1. **Datos y recuperación**: validar el bloqueo entre pestañas, las copias académicas, restauración completa en perfil limpio, conflictos, cuota, fallos y actualización PWA. El ZIP académico agrupa el JSON del espacio y los diarios. Los análisis grandes se respaldan por separado; los originales PDF y cachés TEI no se incluyen. Restauración de cuadernos transaccional y aditiva; sustitución explícita del JSON con copia previa. No existe una transacción global entre IndexedDB y localStorage. Si falla el segundo paso, los diarios incorporados permanecen y la restauración es reintentable.
2. **Cierre académico/documental y visual**: recorrer todos los menús y perfiles en Chromium/WebKit, escritorio, iPad vertical/horizontal y móvil, tres temas y zoom; corregir desbordamientos. Comprobar Word y PDF en casos A/B, cuaderno extenso, griego politónico, saltos y márgenes; distinguir prueba automatizada de Word/Pages/Safari en un dispositivo real. Resolver errores críticos; no inventar repertorios ni ratificaciones. La programación de Griego I sigue siendo editable/provisional.
3. **Candidato de publicación**: README y versión coherentes, inventario de limitaciones visibles, revisión de licencias/privacidad, matriz completa CI y offline, prueba de actualización desde versión anterior con datos, prueba docente local en iPad/Mac y copia recuperable. Sólo publicar con autorización.

Estado orientativo: funcionalidad local ampliamente implementada; cierre de calidad y recuperación todavía en curso. El porcentaje de avance es una apreciación, no una métrica de pruebas ni una estimación temporal. Las pruebas deben aprobarse sobre la versión candidata exacta. La estabilidad física en iPad requiere prueba real.

## K04.11a
K04.10d validada (push 49395937165 y PR 49396308382). Se añade protección del borrador de ficha, bloqueo de actualización con cambios pendientes y activación manual sólo con un cliente en el ámbito de la PWA. La prueba simula una segunda versión del service worker desde el servidor de pruebas, no una publicación real. Pendiente CI del cambio.

K04.11b: se incorpora la recuperación cruzada de una copia académica real a un contexto limpio, con cotejo estructural y reapertura sin red. Se incorpora matriz de interfaz (escritorio, iPad vertical/horizontal y móvil, tres temas, 120% de zoom) y comprobación de desbordamientos, más capturas sintéticas de evidencia. Requiere validar resultados y revisar capturas antes de cerrar el paquete visual.

K04.11c: auditoría documental automatizada de igualdad de contenido, marcas y márgenes entre vista previa, impresión y Word; encabezados sin huérfanos en OpenXML, fuentes en ambas salidas y comprobación de PDF multipágina en Chromium. Se conservan muestras sintéticas en CI. Pendiente resultado, inspección de muestras y prueba real en los dispositivos docentes.

K04.11d/e: pruebas de recuperación limpia y offline superadas en ambos motores en 49398073112. Se corrigen nombres accesibles y selección del DOM de vista previa, además de dos desbordamientos de desplegables en WebKit; la matriz completa y la actualización requieren revalidación.

K04.11f: en K04.11d han pasado 59 unitarias y 54 de 56 recorridos. PWA y documentos aprobados; sólo quedan los dos desbordamientos WebKit ya abordados en K04.11e. Se incorpora el cotejo y los avisos de dependencias, la documentación de privacidad y una prueba de despliegue bajo /Kibotos/ (ruta de proyecto), con exportación Word offline. No se otorga licencia general del código sin decisión del titular.

K04.11g: inspección directa de capturas y documentos de K04.11d (artefacto 16811578412) revela una página residual con el final de una URL en el render LibreOffice del examen Word. Corrección de párrafos multilínea/atribuciones y separación visual de metadatos. Revalidación de documentos reales pendiente; no se modifica texto, puntos, márgenes ni tipografía.

K04.11h: no se considera resuelto el desbordamiento por el primer ajuste: 49399353858 todavía 54/56. Se modifica específicamente el espacio y apariencia cerrada de los selectores largos, sin sustituir el menú nativo. Pruebas originales intactas; CI pendiente.

## K04.12a · Preparación de 1.0.0-rc.1
Se marca el candidato como preliminar. El empaquetado usa lista explícita de archivos de distribución coincidente con la precaché, comprueba los bytes contra HEAD, inventario SHA-256 y paquete reproducible. El artefacto sólo se genera tras aprobar unitarias y navegador en el mismo commit; no publica Pages. [Recorrido de aceptación Mac/iPad](PRUEBA-CANDIDATO.md). Aún deben pasar la matriz completa y la prueba docente real.

K04.12b: K04.11h 60 unitarias y 57/58 navegador; quedan corregidos los dos selectores originales y se detecta un tercer desbordamiento en el recorrido móvil de Léxico. Se aplica el tratamiento de selector largo a Repertorio. Falta CI completa del candidato exacto y prueba real.
