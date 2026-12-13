# AÃ±adir dominio al catÃ¡logo

Un dominio es una secciÃ³n estructurada dentro de una fuente del catÃ¡logo, como Conceptos, Citas o Preguntas.
AÃ±adirlo crea una hoja para esa fuente; no registra un libro nuevo ni importa un catÃ¡logo maestro.

## Antes de comenzar

- Registra o carga una fuente del catÃ¡logo y Ã¡brela desde **CatÃ¡logo**.
- Configura el servicio de Google Drive API e inicia sesiÃ³n con permiso para crear hojas. La acciÃ³n **Dominio** requiere permisos de administrador.
- Desactiva los **datos de ejemplo locales** para este procedimiento. Crear hojas de dominios predefinidos desde el selector no estÃ¡ disponible en ese modo; utiliza los dominios que ya incluyen los libros de ejemplo.

## Crear un dominio

1. Abre **CatÃ¡logo** y selecciona el libro o la fuente que contendrÃ¡ el dominio.
2. Selecciona **+ Dominio** en la cabecera de la fuente.
3. Abre **Seleccionar dominio** y elige un tipo disponible. Solo aparecen los tipos que todavÃ­a no existen en esa fuente.
4. La creaciÃ³n comienza al seleccionar el tipo. Espera a que termine la solicitud; el selector se desactiva mientras se procesa.
5. Si la operaciÃ³n tiene Ã©xito, la aplicaciÃ³n actualiza las hojas de la fuente y selecciona la pestaÃ±a del dominio nuevo.

Antes de elegir un tipo, puedes cerrar el selector con el botÃ³n de cancelar. Si no quedan opciones, la fuente ya contiene todos los tipos de dominio compatibles.

## Elegir el dominio adecuado

| Dominio | Contenido habitual |
| --- | --- |
| Ãndice | CapÃ­tulos, temas, subtemas y taxonomÃ­a de etiquetas |
| Conceptos | Ideas, definiciones y categorÃ­as |
| Glosario | Vocabulario y significados en contexto |
| Personajes | Personas o personajes y sus descripciones |
| Lugares | Ubicaciones y contexto geogrÃ¡fico |
| Citas | Citas y reflexiones |
| Pasajes | Fragmentos de lectura mÃ¡s extensos |
| Eventos del libro | Eventos y su secuencia |
| Relaciones | Relaciones entre personajes |
| Asociaciones | Conexiones entre conceptos |
| Preguntas | Enunciados, respuestas y material de prÃ¡ctica |

El selector utiliza los tipos de dominio predefinidos de la aplicaciÃ³n y sus campos estÃ¡ndar. No permite inventar un tipo de dominio arbitrario ni diseÃ±ar un esquema nuevo.

Las hojas de personajes usan la cabecera `roleType` para roles narrativos como protagonista o antagonista.
La cabecera `role` indica el papel del personaje, por ejemplo amigo o arrendador. En hojas existentes,
cambia primero la cabecera anterior `role` por `roleType` y despuÃ©s `source` por `role`. Revisa los
valores anteriores de fuente, que pueden ser tÃ­tulos de libros en vez de roles de personajes.

## AÃ±adir contenido al dominio

1. MantÃ©n seleccionado el dominio nuevo. En escritorio, utiliza las pestaÃ±as; en mÃ³vil, el selector de vista de la cabecera.
2. Selecciona **+ Entrada** para abrir el formulario. AÃ±adir contenido requiere permiso de escritura.
3. Completa los campos obligatorios y elige etiquetas cuando corresponda.
4. Para los dominios que usan etiquetas, define primero las necesarias en **Ãndice**; los demÃ¡s formularios las validan contra esa taxonomÃ­a.
5. Guarda y revisa el indicador de sincronizaciÃ³n de la entrada. Crear el dominio no lo llena automÃ¡ticamente de contenido ni genera preguntas.

Abre el campo de etiquetas para ver las disponibles en orden alfabÃ©tico. DesplÃ¡zate por ellas o
escribe para filtrar las sugerencias; las etiquetas seleccionadas no se repiten en las sugerencias.

Para los conceptos, selecciona una categorÃ­a usada en el libro actual o aÃ±ade una propia. Las
categorÃ­as de conceptos descargados y entradas guardadas se recuerdan en este dispositivo para ese
libro; los demÃ¡s libros tienen listas separadas. No hay categorÃ­as sugeridas de antemano.

Las nuevas entradas del glosario usan por defecto el idioma del libro, que puedes cambiar para
cada entrada. Si el libro no tiene idioma, introduce uno antes de guardar.

El libro y el autor se toman del libro seleccionado en el catÃ¡logo, sin introducirlos en el
formulario. Si falta alguno de esos valores en el catÃ¡logo, se guarda vacÃ­o.

En escritorio, utiliza el botÃ³n de ampliar junto al de cerrar para mostrar el formulario a pantalla
completa; pÃºlsalo de nuevo para restaurar su tamaÃ±o. En pantallas estrechas, los formularios ya ocupan
toda la pantalla.

### SincronizaciÃ³n de entradas

Las entradas nuevas y editadas se guardan primero en este dispositivo. El formulario se cierra mientras la sincronizaciÃ³n continÃºa en segundo plano. Si falla la conexiÃ³n o la solicitud, la entrada queda pendiente y un mensaje identifica el libro y la entrada. Las actualizaciones pendientes y las creaciones que no se enviaron se reintentan automÃ¡ticamente cuando la aplicaciÃ³n estÃ¡ conectada y has iniciado sesiÃ³n con la cuenta que las guardÃ³; utiliza el control de reintento para reintentar una entrada manualmente.

Una solicitud de creaciÃ³n puede llegar al servidor aunque se pierda la respuesta. En ese caso, la aplicaciÃ³n no la repite automÃ¡ticamente. Comprueba el servidor antes de reintentar y confirma la advertencia, ya que el reintento podrÃ­a crear un duplicado. Los cambios en datos de ejemplo locales permanecen en este dispositivo.

Si una entrada se guardÃ³ sin una cuenta identificable, utiliza su control de reintento y confirma la cuenta con la que has iniciado sesiÃ³n antes de enviarla. Las entradas que hacen referencia a otras pendientes esperan a que estas se sincronicen primero.

Al eliminar una entrada en modo remoto, permanece visible como **EliminaciÃ³n pendiente de sincronizaciÃ³n** hasta que el servidor confirme la eliminaciÃ³n. El control de reintento permite revisarla o reintentarla. Antes de enviar una eliminaciÃ³n, la aplicaciÃ³n busca la fila actual de la entrada en el servidor. Si se pierde la respuesta o no se encuentra la entrada, comprueba el servidor antes de usar el control de reintento: confirma si la entrada ya no existe o verifica su identidad antes de reintentar. La aplicaciÃ³n no repite automÃ¡ticamente una eliminaciÃ³n de resultado incierto.

Si se elimina una creaciÃ³n local que no se habÃ­a enviado, se borra localmente sin solicitar nada al servidor. Si su solicitud de creaciÃ³n podrÃ­a haber llegado al servidor, se elimina la entrada local y se advierte que podrÃ­a quedar una copia en el servidor. En el modo de datos de ejemplo locales, las eliminaciones son solo locales.

## Si falta algo

- **No aparece Dominio:** comprueba el inicio de sesiÃ³n y los permisos.
- **No aparece un tipo en el selector:** puede existir ya; selecciona su pestaÃ±a.
- **Falla la creaciÃ³n:** revisa la configuraciÃ³n del servicio, la conexiÃ³n y el acceso a la fuente. Lee el error antes de volver a intentarlo.
- **Un dominio con contenido parece vacÃ­o:** limpia o ajusta la bÃºsqueda compartida. Los filtros de texto, etiquetas, libro, autor y colaborador tambiÃ©n se aplican dentro de los dominios del catÃ¡logo.