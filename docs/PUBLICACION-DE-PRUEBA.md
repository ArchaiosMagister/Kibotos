# Publicación de prueba · Kibotos 1.0.0-rc.1

El titular autoriza publicar la web para pruebas en iPhone, iPad y Mac. El candidato ff5abc86119de46c9c77eee0b0bcbd4b98aa59bd superó 60 pruebas unitarias y 58 de navegador tanto en push como en PR. La PR #1 se fusionó como a9bf973ad58fc273f76ca70fedaee436500987e3; el árbol es idéntico al candidato.

El job Pages de test.yml sólo se ejecuta en main por push o ejecución manual, después de unit y browser. Construye el ZIP del candidato con el inventario existente, publica exclusivamente site/ mediante acciones oficiales de Pages y comprueba los 47 archivos servidos por HTTPS contra su manifiesto SHA-256. No modifica los archivos de aplicación validados, ni publica archivos de pruebas, copias docentes, corpus anotados externos ni ZIP de evidencia. Requiere que Pages esté configurado con fuente GitHub Actions (Settings > Pages > Source); si el propietario mantiene publicación por rama, debe comprobar ese origen o cambiarlo. No se afirma que el sitio esté operativo hasta confirmar el despliegue. El identificador 1.0.0-rc.1 permanece visible: publicación para aceptación, no certificación física todavía.

URL prevista: https://archaiosmagister.github.io/Kibotos/

El protocolo de aceptación es docs/PRUEBA-CANDIDATO.md. Dropbox, Lexicon y archivo nacional PAU continúan aplazados. No se modifican Scrinium, GeneradorExamenes ni ScholaClassica.

## Reparación del despliegue
La ejecución 49405832293 superó las 60 unitarias y los 58 recorridos de navegador. El job de publicación construyó y subió correctamente el artefacto 16816035892, pero deploy-pages@v4 falló antes de crear el despliegue: su búsqueda interna por nombre no encontró el artefacto recién subido. La API REST de Actions sí confirma su existencia. Se separan preparación y despliegue en dos jobs y se transmite el ID devuelto por la subida, con nombre por ejecución/intento. El despliegue comprueba ese ID en la ejecución y commit exactos, comprueba main y utiliza el endpoint oficial de Pages con OIDC y los permisos limitados del workflow, sin credenciales adicionales. Después verifica por HTTPS los 47 archivos originales. Las pruebas completas siguen siendo requisito y no se cambian recursos de la web. Pendiente resultado del nuevo despliegue.
