# Léxico escolar y revisión de documentos

El corpus público se abre automáticamente. Para importar material privado, **Banco → Más opciones del banco → Importar lecturas docentes** admite tanto el original como el paquete privado R2. La versión R2 conserva el corpus y añade glosas en castellano y valenciano. Si ya hay lecturas y propuestas guardadas, **Léxico → Vocabulario PAU 2020–2021 → Cargar vocabulario JSON** acepta el paquete completo R2 y actualiza exclusivamente el vocabulario. Sustituye el repertorio léxico local. Los paquetes privados se conservan fuera de la aplicación distribuible.

En el lector se distingue la hoja histórica de las propuestas complementarias. El enunciado escolar y la grafía de la hoja son independientes. La búsqueda admite lemas, formas y glosas. En **Elegir glosas** se usa la lengua del documento y solo pasan las entradas que se marquen. Cambiar de lengua después de incorporarlas conserva las glosas editadas. La selección por lemas está disponible para pasajes idénticos al original docente. Incluye propuestas pendientes y no decide la acepción por el profesor.

En el buscador gramatical selecciona **Corpus docente anotado**. El lema exacto requiere propuestas activadas y conserva acentos y espíritus. **En la misma palabra** agrupa las evidencias por su posición principal. Con **Todos los conceptos** exige que todas las marcas estén en esa posición.

## Comprobaciones privadas

Con las variables de entorno CV_FILE y EULEXIS_FILE apuntando a los dos paquetes, ejecuta `node scripts/audit-cv-reader.mjs`. La auditoría comprueba los enlaces y la presencia de glosas sin volcar pasajes. Para los recorridos de navegador se puede indicar CV_R2_FILE y, opcionalmente, CV_PDF con uno de los originales valencianos registrados. Mantén fuera de Git las trazas y capturas que incluyan material docente.
