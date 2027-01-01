# Añadir dominio al catálogo

Un dominio es una sección estructurada dentro de una fuente del catálogo, como Conceptos, Citas o Preguntas.
Añadirlo crea una hoja para esa fuente; no registra un libro nuevo ni importa un catálogo maestro.

## Antes de comenzar

- Registra o carga una fuente del catálogo y ábrela desde **Catálogo**.
- Configura el servicio de Google Drive API e inicia sesión con permiso para crear hojas. La acción **Dominio** requiere permisos de administrador.
- Desactiva los **datos de ejemplo locales** para este procedimiento. Crear hojas de dominios predefinidos desde el selector no está disponible en ese modo; utiliza los dominios que ya incluyen los libros de ejemplo.

## Crear un dominio

1. Abre **Catálogo** y selecciona el libro o la fuente que contendrá el dominio.
2. Selecciona **+ Dominio** en la cabecera de la fuente.
3. Abre **Seleccionar dominio** y elige un tipo disponible. Solo aparecen los tipos que todavía no existen en esa fuente.
4. La creación comienza al seleccionar el tipo. Espera a que termine la solicitud; el selector se desactiva mientras se procesa.
5. Si la operación tiene éxito, la aplicación actualiza las hojas de la fuente y selecciona la pestaña del dominio nuevo.

Antes de elegir un tipo, puedes cerrar el selector con el botón de cancelar. Si no quedan opciones, la fuente ya contiene todos los tipos de dominio compatibles.

## Elegir el dominio adecuado

Consulta **Uso de los Dominios** para saber qué necesita cada dominio y qué vistas ofrece.

| Dominio | Contenido habitual |
| --- | --- |
| Índice | Capítulos, temas, subtemas y taxonomía de etiquetas |
| Conceptos | Ideas, definiciones y categorías |
| Glosario | Vocabulario y significados en contexto |
| Personajes | Personas o personajes y sus descripciones |
| Lugares | Ubicaciones y contexto geográfico |
| Citas | Citas y reflexiones |
| Pasajes | Fragmentos de lectura más extensos |
| Eventos del libro | Eventos y su secuencia |
| Relaciones | Relaciones entre personajes |
| Asociaciones | Conexiones entre conceptos |
| Preguntas | Enunciados, respuestas y material de práctica |

El selector utiliza los tipos de dominio predefinidos de la aplicación y sus campos estándar. No permite inventar un tipo de dominio arbitrario ni diseñar un esquema nuevo.

Las hojas de personajes usan la cabecera `roleType` para roles narrativos como protagonista o antagonista.
La cabecera `role` indica el papel del personaje, por ejemplo amigo o arrendador. En hojas existentes,
cambia primero la cabecera anterior `role` por `roleType` y después `source` por `role`. Revisa los
valores anteriores de fuente, que pueden ser títulos de libros en vez de roles de personajes.

## Añadir contenido al dominio

1. Mantén seleccionado el dominio nuevo. En escritorio, utiliza las pestañas; en móvil, el selector de vista de la cabecera.
2. Selecciona **+ Entrada** para abrir el formulario. Añadir contenido requiere permiso de escritura.
3. Completa los campos obligatorios y elige etiquetas cuando corresponda.
4. Para los dominios que usan etiquetas, define primero las necesarias en **Índice**; los demás formularios las validan contra esa taxonomía.
5. Guarda y revisa el indicador de sincronización de la entrada. Crear el dominio no lo llena automáticamente de contenido ni genera preguntas.

Abre el campo de etiquetas para ver las disponibles en orden alfabético. Desplázate por ellas o
escribe para filtrar las sugerencias; las etiquetas seleccionadas no se repiten en las sugerencias.

Para los conceptos, selecciona una categoría usada en el libro actual o añade una propia. Las
categorías de conceptos descargados y entradas guardadas se recuerdan en este dispositivo para ese
libro; los demás libros tienen listas separadas. No hay categorías sugeridas de antemano.

Las nuevas entradas del glosario usan por defecto el idioma del libro, que puedes cambiar para
cada entrada. Si el libro no tiene idioma, introduce uno antes de guardar.

El libro y el autor se toman del libro seleccionado en el catálogo, sin introducirlos en el
formulario. Si falta alguno de esos valores en el catálogo, se guarda vacío.

En escritorio, utiliza el botón de ampliar junto al de cerrar para mostrar el formulario a pantalla
completa; púlsalo de nuevo para restaurar su tamaño. En pantallas estrechas, los formularios ya ocupan
toda la pantalla.

### Sincronización de entradas

Las entradas nuevas y editadas se guardan primero en este dispositivo. El formulario se cierra mientras la sincronización continúa en segundo plano. Si falla la conexión o la solicitud, la entrada queda pendiente y un mensaje identifica el libro y la entrada. Las actualizaciones pendientes y las creaciones que no se enviaron se reintentan automáticamente cuando la aplicación está conectada y has iniciado sesión con la cuenta que las guardó; utiliza el control de reintento para reintentar una entrada manualmente.

Una solicitud de creación puede llegar al servidor aunque se pierda la respuesta. En ese caso, la aplicación no la repite automáticamente. Comprueba el servidor antes de reintentar y confirma la advertencia, ya que el reintento podría crear un duplicado. Los cambios en datos de ejemplo locales permanecen en este dispositivo.

Si una entrada se guardó sin una cuenta identificable, utiliza su control de reintento y confirma la cuenta con la que has iniciado sesión antes de enviarla. Las entradas que hacen referencia a otras pendientes esperan a que estas se sincronicen primero.

Al eliminar una entrada en modo remoto, permanece visible como **Eliminación pendiente de sincronización** hasta que el servidor confirme la eliminación. El control de reintento permite revisarla o reintentarla. Antes de enviar una eliminación, la aplicación busca la fila actual de la entrada en el servidor. Si se pierde la respuesta o no se encuentra la entrada, comprueba el servidor antes de usar el control de reintento: confirma si la entrada ya no existe o verifica su identidad antes de reintentar. La aplicación no repite automáticamente una eliminación de resultado incierto.

Si se elimina una creación local que no se había enviado, se borra localmente sin solicitar nada al servidor. Si su solicitud de creación podría haber llegado al servidor, se elimina la entrada local y se advierte que podría quedar una copia en el servidor. En el modo de datos de ejemplo locales, las eliminaciones son solo locales.

## Si falta algo

- **No aparece Dominio:** comprueba el inicio de sesión y los permisos.
- **No aparece un tipo en el selector:** puede existir ya; selecciona su pestaña.
- **Falla la creación:** revisa la configuración del servicio, la conexión y el acceso a la fuente. Lee el error antes de volver a intentarlo.
- **Un dominio con contenido parece vacío:** limpia o ajusta la búsqueda compartida. Los filtros de texto, etiquetas, libro, autor y colaborador también se aplican dentro de los dominios del catálogo.