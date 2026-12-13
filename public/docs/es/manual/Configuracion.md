# ConfiguraciÃ³n

Abre **ConfiguraciÃ³n** en la navegaciÃ³n superior para ajustar tu espacio de trabajo.

## Apariencia e idioma

- **Tema:** elige Claro u Oscuro. La aplicaciÃ³n y el manual se actualizan juntos.
- **TamaÃ±o del texto:** reduce o aumenta el tamaÃ±o de lectura.
- **Idioma:** selecciona inglÃ©s o espaÃ±ol. El manual cambia a la traducciÃ³n del mismo tema cuando estÃ¡ disponible.

Estas preferencias se guardan en este navegador.

## ConfiguraciÃ³n del servicio

El servicio de persistencia se selecciona en la configuraciÃ³n del despliegue, no desde
ConfiguraciÃ³n.

El administrador configura `src/environments/environment.ts` con una de estas opciones:

### Google Drive (predeterminado)

Deja `googleClientId` vacÃ­o:

```typescript
googleClientId: ''
```

La aplicaciÃ³n usa directamente las API de Google Drive y Sheets con tu cuenta de Google. Crea las
carpetas y hojas necesarias en tu Drive cuando se requieren. El despliegue debe proporcionar un
`googleClientId` vÃ¡lido y autorizar su origen en Google Cloud.

### Google Drive API

Configura `googleClientId` con la URL de la aplicaciÃ³n web desplegada:

```typescript
googleClientId: 'https://script.google.com/macros/s/DEPLOYMENT_ID/exec'
```

Cuando la URL estÃ¡ presente, la aplicaciÃ³n usa los adaptadores de Drive y la autenticaciÃ³n mediante
token de ID de Google. La URL debe terminar en `/exec`; los usuarios no pueden cambiarla desde
ConfiguraciÃ³n.

Las solicitudes a Google Drive API tienen un tiempo de espera de **un minuto (60 segundos)**.
Espera a que termine la solicitud, especialmente al **Clonar catÃ¡logo maestro**; no repitas el envÃ­o
mientras siga pendiente.

## Probar datos de ejemplo locales

Cuando el CatÃ¡logo no tenga libros disponibles, selecciona **Cargar datos de muestra** en su estado
vacÃ­o y confirma el aviso. Los datos y las modificaciones se guardan en este dispositivo; mientras
este modo estÃ¡ activo no se envÃ­an solicitudes al servidor de la aplicaciÃ³n.

Los ejemplos se agregan una sola vez; los que edites o elimines no se restauran al cambiar de modo.
DespuÃ©s de borrar todos los datos locales, vuelve al CatÃ¡logo vacÃ­o y carga una copia nueva.

## Borrar datos locales

La opciÃ³n para **eliminar todos los datos locales** borra la base de datos del navegador tras la confirmaciÃ³n. No modifica los datos del servidor. Conserva cualquier trabajo que solo exista localmente y actualiza la pÃ¡gina antes de volver a sincronizar.

## Problemas de conexiÃ³n

Comprueba tu conexiÃ³n, la URL desplegada, el inicio de sesiÃ³n y los permisos. Si esperas datos remotos, verifica que el modo de datos de ejemplo locales estÃ© desactivado.