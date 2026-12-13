# Configuración

Abre **Configuración** en la navegación superior para ajustar tu espacio de trabajo.

## Apariencia e idioma

- **Tema:** elige Claro u Oscuro. La aplicación y el manual se actualizan juntos.
- **Tamaño del texto:** reduce o aumenta el tamaño de lectura.
- **Idioma:** selecciona inglés o español. El manual cambia a la traducción del mismo tema cuando está disponible.

Estas preferencias se guardan en este navegador.

## Configuración del servicio

El servicio de persistencia se selecciona en la configuración del despliegue, no desde
Configuración.

El administrador configura `src/environments/environment.ts` con una de estas opciones:

### Google Drive (predeterminado)

Deja `googleClientId` vacío:

```typescript
googleClientId: ''
```

La aplicación usa directamente las API de Google Drive y Sheets con tu cuenta de Google. Crea las
carpetas y hojas necesarias en tu Drive cuando se requieren. El despliegue debe proporcionar un
`googleClientId` válido y autorizar su origen en Google Cloud.

### Google Drive API

Configura `googleClientId` con la URL de la aplicación web desplegada:

```typescript
googleClientId: 'https://script.google.com/macros/s/DEPLOYMENT_ID/exec'
```

Cuando la URL está presente, la aplicación usa los adaptadores de Drive y la autenticación mediante
token de ID de Google. La URL debe terminar en `/exec`; los usuarios no pueden cambiarla desde
Configuración.

Las solicitudes a Google Drive API tienen un tiempo de espera de **un minuto (60 segundos)**.
Espera a que termine la solicitud, especialmente al **Clonar catálogo maestro**; no repitas el envío
mientras siga pendiente.

## Probar datos de ejemplo locales

Cuando el Catálogo no tenga libros disponibles, selecciona **Cargar datos de muestra** en su estado
vacío y confirma el aviso. Los datos y las modificaciones se guardan en este dispositivo; mientras
este modo está activo no se envían solicitudes al servidor de la aplicación.

Los ejemplos se agregan una sola vez; los que edites o elimines no se restauran al cambiar de modo.
Después de borrar todos los datos locales, vuelve al Catálogo vacío y carga una copia nueva.

## Borrar datos locales

La opción para **eliminar todos los datos locales** borra la base de datos del navegador tras la confirmación. No modifica los datos del servidor. Conserva cualquier trabajo que solo exista localmente y actualiza la página antes de volver a sincronizar.

## Problemas de conexión

Comprueba tu conexión, la URL desplegada, el inicio de sesión y los permisos. Si esperas datos remotos, verifica que el modo de datos de ejemplo locales esté desactivado.