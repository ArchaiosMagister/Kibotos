# Kibotos · prueba de aceptación local (1.0.0-rc.4)

Este es un candidato, no la versión publicada. La copia ZIP se construye sólo con archivos versionados de la aplicación y se comprueba por SHA-256. No contiene bancos personales ni copias de seguridad del profesor.

## Mac

1. Extraer el ZIP en una carpeta nueva y entrar en `site`.
2. En Terminal, desde esa carpeta, ejecutar `python3 -m http.server 8123 --bind 127.0.0.1` (Python 3 instalado).
3. Abrir `http://localhost:8123/` en un perfil de navegador de prueba. No abrir index.html con file://. No usar simultáneamente otra instancia de Kibotos en el mismo origen.
4. Comprobar la versión visible y que el banco de una instalación nueva está vacío. Abrir una edición de Biblioteca y guardar un pasaje voluntariamente. Esperar a que se complete la instalación offline antes de desconectar.
5. Cerrar el servidor al finalizar. Los cambios permanecen en el perfil y origen del navegador, no en la carpeta ZIP.

## iPad

Para probar instalación PWA real se necesita servir exactamente la carpeta site mediante HTTPS en un origen de prueba distinto del futuro sitio definitivo. No sirve copiar el HTML a Archivos ni acceder al servidor HTTP del Mac por la LAN para validar Service Workers/Web Locks. No se crea un alojamiento ni se publica nada automáticamente. Safari/WebKit emulado en CI no sustituye esta prueba física.

## Recorrido de aceptación

- Banco: crear una ficha propia de prueba, cambiar de sección sin guardar, volver y comprobar borrador, guardar y comprobar persistencia; revisar edición inmutable de fuentes.
- Biblioteca: abrir una edición incluida, guardar una selección con referencia, y probar sin red; revisar edición, griego politónico y navegación.
- Δοκιμαστής: crear un examen A/B, cambiar un subrayado y una pregunta, registrar uso y guardar versión, comprobar independencia de A/B y recuperar el documento exacto. Exportar Word y PDF; abrirlos con Word/Pages y revisar griego, subrayados, márgenes y saltos.
- Cuadernos: añadir dos tarjetas, descartar y recuperar una, modificar preguntas y guardar dos revisiones; comprobar vista previa, Word y PDF.
- Historial: comprobar filtros, versiones y usos; exportar copia académica ZIP y, si hay análisis, ZIP de análisis. Restaurar en un perfil de prueba distinto y comparar documentos.
- Interfaz: escritorio e iPad vertical/horizontal, teclado virtual, modo claro/oscuro/OLED y zoom; comprobar que no se ocultan controles, que Gentium presenta bien el griego politónico, y que las hojas de examen conservan el aspecto de documento impreso.
- PWA: reabrir sin red tras instalación, comprobar acceso a las ediciones descargadas expresamente y exportación. Cerrar otras pestañas antes de actualizar. No borrar los datos del sitio como método de actualización.

Anotar para cada incidencia: commit/versión, dispositivo, navegador, sección y pasos de reproducción; evitar datos docentes privados en las capturas.

## Límites deliberados

Sin sincronización Dropbox, sin ampliación nacional PAU y sin integración Lexicon. Las propuestas gramaticales no son ratificaciones docentes. La copia académica no incluye los PDF originales ni las ediciones descargadas; el ZIP de análisis es independiente. Las dos copias no están cifradas. No importar materiales reales hasta comprobar el recorrido de copia y recuperación en el dispositivo.

Este paquete no equivale a aprobación de publicación. Sólo el titular puede autorizarla.

## Pulido de iOS (RC4)
En iPhone e iPad, comprueba que la franja de la zona superior deja al menos 25 px antes de la cabecera interactiva, y que respeta el área segura física y la barra de inicio. Prueba el iPad con y sin teclado/trackpad, en ambas orientaciones; no debe aparecer un margen extra en Mac. Comprueba especialmente la separación entre «Nuevo texto» y la primera ficha, la alineación de campos, los desplegables y las referencias largas. El emulador no reproduce el difuminado real del sistema.
