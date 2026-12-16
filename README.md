<div align="center">

# WelcomeBots

**Bienvenidas, despedidas y registros de Discord con un editor visual por servidor.**

![Node.js](https://img.shields.io/badge/Node.js-22.13%2B-339933?logo=nodedotjs&logoColor=white)
![discord.js](https://img.shields.io/badge/discord.js-v14-5865F2?logo=discord&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-integrado-225A87?logo=sqlite&logoColor=white)
[![Licencia MIT](https://img.shields.io/badge/Licencia-MIT-8957E5)](LICENSE)

[Instalación](#instalación) · [Primer mensaje](#primer-mensaje) · [Editor](#estudio-visual) · [Registros](#registros) · [Problemas frecuentes](#problemas-frecuentes)

</div>

WelcomeBots reúne el bot, el panel web y SQLite en un único proceso de Node.js. Una misma instalación puede atender a varios servidores de Discord. Cada servidor tiene sus propios canales, reglas, diseños y destinos de registro.

El bot funciona con una lista privada de servidores autorizados. El panel usa Discord OAuth2 y comprueba que el usuario tenga permiso para gestionar el servidor seleccionado.

## Funciones

| Módulo | Qué puedes configurar |
| --- | --- |
| Bienvenida | Publica en uno o varios canales, personaliza la tarjeta y alterna entre mensajes. |
| Despedida | Usa canales, textos, imágenes y colores independientes de la bienvenida. |
| Autorroles | Asigna varios roles al entrar o después de la verificación. |
| Mensaje privado | Envía un saludo personal en texto simple o con título y color. |
| Verificación | Publica un botón, concede un rol y personaliza la respuesta privada. |
| Invitaciones | Intenta identificar al invitador y muestra un texto alternativo si hay dudas. |
| Registros | Distribuye 30 tipos de eventos en nueve categorías mediante webhooks. |

El panel incluye búsqueda de servidores, contador de miembros y módulos activos, tema configurable y un icono de pestaña que cambia según el servidor. La apariencia del panel se guarda en el navegador. Los ajustes del bot se guardan en SQLite.

## Instalación

Necesitas **Node.js 22.13 o superior** (se recomienda Node.js 24), npm, Git y una aplicación de Discord. SQLite se inicializa automáticamente al arrancar.

### 1. Prepara la aplicación de Discord

1. Entra en el [portal de desarrolladores de Discord](https://discord.com/developers/applications) y crea o selecciona una aplicación.
2. Copia el **Application ID** para `CLIENT_ID`, el token de **Bot** para `DISCORD_TOKEN` y el secreto de **OAuth2** para `CLIENT_SECRET`.
3. En **Bot → Privileged Gateway Intents**, activa **Server Members Intent**. Para registrar el contenido de mensajes, activa también **Message Content Intent**. Consulta la [guía de intents de Discord](https://docs.discord.com/developers/events/gateway#privileged-intents).
4. En **OAuth2 → Redirects**, añade `http://localhost:3000/auth/discord/callback` para las pruebas locales.
5. En **Installation**, configura la instalación en servidores con los ámbitos `bot` y `applications.commands`. Asigna los [permisos necesarios](#permisos) y usa el enlace de instalación para invitar al bot. Consulta la [guía de instalación de Discord](https://docs.discord.com/developers/quick-start/getting-started).

### 2. Descarga el código

```bash
git clone https://github.com/BlommamPro/welcome-bot-dashboard.git
cd welcome-bot-dashboard
npm install --omit=dev
```

Crea el archivo local de configuración desde la raíz del proyecto. Este comando funciona en Windows, macOS y Linux y evita sobrescribir un archivo existente.

```bash
node -e "const fs = require('node:fs'); fs.copyFileSync('.env.example', '.env', fs.constants.COPYFILE_EXCL)"
```

### 3. Configura el entorno

Genera una clave aleatoria y copia el resultado en `SESSION_SECRET`.

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Edita `.env` con tus valores. Para copiar el ID de un servidor, activa el modo desarrollador de Discord y abre el menú contextual de su icono.

```dotenv
DISCORD_TOKEN=
CLIENT_ID=
GUILD_IDS=123456789012345678,987654321098765432

DASHBOARD=true
CLIENT_SECRET=
CALLBACK_URL=http://localhost:3000/auth/discord/callback
SESSION_SECRET=
PORT=3000

MESSAGE_CONTENT=false
```

| Variable | Uso |
| --- | --- |
| `DISCORD_TOKEN` | Token privado del bot. |
| `CLIENT_ID` | ID de la aplicación que registra los comandos y autentica el panel. |
| `GUILD_IDS` | Lista obligatoria de IDs permitidos, separados por comas. Reemplaza los ejemplos. |
| `DASHBOARD` | Usa `false` para ejecutar solo el bot con los ajustes guardados. |
| `CLIENT_SECRET` | Secreto OAuth2 de la aplicación. Necesario con el panel activo. |
| `CALLBACK_URL` | Dirección de retorno del panel. Debe coincidir exactamente con la registrada en Discord. |
| `SESSION_SECRET` | Clave privada de las sesiones del panel. Conserva la misma entre arranques. |
| `PORT` | Puerto del panel. El valor predeterminado es `3000`. |
| `MESSAGE_CONTENT` | Activa el acceso al contenido si también está habilitado en Discord. |
| `DATA_DIR` | Directorio opcional de la base de datos. Por defecto se usa `data/`. |

> [!IMPORTANT]
> Mantén `.env` fuera de Git. Para acceder al panel desde Internet usa HTTPS, registra la dirección completa en Discord y actualiza `CALLBACK_URL`. Por ejemplo, `https://panel.example.com/auth/discord/callback`. El proxy debe comunicar el protocolo HTTPS a la aplicación.

### 4. Inicia el bot

```bash
npm start
```

Espera a que la consola confirme la conexión a Discord. Abre [el panel local](http://localhost:3000), inicia sesión y selecciona un servidor autorizado. Para desarrollar con reinicio automático, instala las dependencias completas con `npm install` y ejecuta `npm run dev`.

## Permisos

| Función | Permisos del bot |
| --- | --- |
| Publicar mensajes y tarjetas | Ver canal, Enviar mensajes, Insertar enlaces y Adjuntar archivos. |
| Actualizar la verificación | Leer el historial de mensajes en el canal correspondiente. |
| Autorroles y verificación | Gestionar roles. Coloca el rol del bot por encima de los roles que asigna. |
| Seguimiento de invitaciones | Gestionar servidor. |
| Crear o reparar webhooks | Ver canal y Gestionar webhooks en cada destino. |
| Auditoría | Ver el registro de auditoría. |
| Registrar mensajes | Ver los canales de origen y habilitar los ajustes de contenido si quieres copiar texto o archivos. |

El propietario, los administradores y quienes tengan **Gestionar servidor** pueden usar el panel. Para asignar roles también se comprueban **Gestionar roles** y la jerarquía del usuario. Quien configura un webhook necesita ver el canal, enviar mensajes y gestionar webhooks en el destino.

## Primer mensaje

1. Abre **Configuración → Bienvenida → General**, activa el módulo y selecciona un canal de prueba.
2. Escribe el mensaje y guarda los cambios.
3. Usa **Estudio** para revisar la tarjeta. El botón **PNG** descarga una muestra sin publicar en Discord.
4. Ejecuta `/config` para revisar los módulos y `/test` para probar la bienvenida o despedida.

| Comando | Resultado |
| --- | --- |
| `/config` | Muestra un resumen privado de la configuración actual. |
| `/test tipo:welcome` | Publica la bienvenida en los canales configurados sin asignar roles ni enviar el mensaje privado. |
| `/test tipo:goodbye` | Publica una despedida de prueba sin que nadie tenga que salir. |

Los comandos requieren **Gestionar servidor** de forma predeterminada. La confirmación de la prueba es privada, pero el mensaje de prueba **sí se publica** en los canales elegidos.

### Variables y formatos

```text
¡Hola, {display}! Te damos la bienvenida a {server}.
Con tu llegada ya somos {count}. Te invitó {inviter}.
```

| Variable | Resultado en bienvenidas y despedidas |
| --- | --- |
| `{user}` | Mención al entrar o nombre de usuario al salir. |
| `{username}` · `{display}` | Nombre de usuario y nombre visible, respectivamente. |
| `{id}` · `{serverId}` | ID del usuario e ID del servidor. |
| `{server}` · `{count}` | Nombre del servidor y cantidad de miembros. |
| `{date}` | Fecha UTC en formato `AAAA-MM-DD`. |
| `{inviter}` | Invitador detectado en la bienvenida o texto alternativo. |

En **General** puedes añadir hasta diez alternativas, una por línea. El bot elige una versión al azar entre ellas y el mensaje principal. Todos los canales seleccionados reciben la misma versión.

- **Texto simple** admite una tarjeta opcional y hasta 2000 caracteres. Tiene prioridad sobre V2.
- **Embed clásico** admite autor, título, enlace, miniatura, pie, iconos, color y fecha.
- **Components V2** combina texto, separadores, tarjeta, galería y botones de enlace. En **Embed** puedes colocar la galería antes del texto y añadir hasta cinco imágenes HTTPS y cinco botones. Los iconos de autor y pie están disponibles en el formato clásico.

Ejemplo de dos botones, uno por línea, con enlaces que puedes sustituir por los de tu comunidad.

```text
Leer las reglas | https://example.com/reglas
Consultar la guía | https://example.com/guia
```

## Estudio visual

Selecciona **Bienvenida** o **Despedida** y empieza con una de las seis plantillas. El lienzo se actualiza en el navegador. Guarda los cambios para aplicar el diseño a los próximos mensajes.

- **Capas**. Mueve avatar, título, nombre y subtítulo. Ajusta posiciones, fuentes, tamaño, sombras y colores.
- **Fondo**. Combina imágenes, degradados, desenfoque, marcos, marca de agua y efectos de órbitas, ondas o estrellas.
- **Edición**. Usa el zoom, el imán de centrado, las flechas para mover un píxel y Mayús con flechas para mover diez. Ctrl + Z deshace y Ctrl + Y rehace.
- **Vista previa**. Simula otro nombre y número de miembros. Copia el diseño entre tarjetas conservando los textos y la imagen de destino.

Elige la composición antes de posicionar las capas. Cambiarla restablece las posiciones. Pasar a **Configuración** cierra el historial temporal de edición.

## Automatizaciones

- **Autorroles**. Selecciona uno o más roles y decide si se entregan al entrar o después de la verificación.
- **Verificación**. Configura canal, rol, título, color, mensaje, botón y respuesta privada. Guarda y pulsa **Enviar al canal** para publicar o actualizar el botón.
- **Mensaje privado**. Personaliza el saludo. Añade un título para usar un mensaje enriquecido. La entrega depende de la privacidad del destinatario.
- **Invitaciones**. El bot compara los usos de las invitaciones. Si varias cambian a la vez, usa el texto alternativo configurado.

## Registros

En **Configuración → Registros**, selecciona un canal privado, activa las categorías necesarias y guarda. El bot crea o reutiliza un webhook. El nombre y la foto (PNG, JPG o WebP de hasta 1 MiB) se aplican a los webhooks activos del servidor. Puedes compartir un canal general o asignar un destino y un webhook específicos a cada categoría.

| Categoría | Eventos |
| --- | --- |
| Miembros | Entradas, salidas y cambios de apodo. |
| Roles | Asignación, retirada, creación y eliminación con permisos explícitos, cambios de propiedades y permisos añadidos o retirados. |
| Moderación | Baneos, retirada de baneos y cambios de aislamiento. |
| Mensajes | Ediciones, eliminaciones individuales y borrados masivos. |
| Voz | Entradas, salidas y cambios de sala. |
| Canales | Creación, cambios y eliminación de canales, permisos por rol o usuario y apertura o eliminación de hilos. |
| Servidor | Cambios del servidor, emojis e invitaciones. |
| Panel | Usuario que guardó la configuración y cambios de activación de módulos. |
| Auditoría | Acción, responsable, objetivo, motivo y cambios disponibles en Discord. |

En **Eventos y destinos → Personalizar eventos** puedes editar el icono, título y color de cada acción. Los eventos mantienen su propio embed aunque se agrupen en un envío. El autor de un mensaje eliminado y el responsable de borrarlo pueden ser personas distintas. Consulta **Auditoría** para identificar al responsable cuando Discord lo indique.

### Cómo interpretar los cambios de permisos

| Evento | Qué muestra el registro |
| --- | --- |
| Canal creado o eliminado | Nombre, ID, tipo, categoría, posición y, cuando corresponda, tema o límite de usuarios. |
| Canal modificado | Valores anteriores y nuevos de las propiedades que cambiaron, como nombre, categoría, modo lento o bitrate. |
| Permisos del canal | Un registro por rol o usuario afectado. Distingue permisos concedidos, denegados y excepciones retiradas. |
| Rol creado o eliminado | Permisos explícitos, color, posición, posibilidad de mencionarlo y visibilidad separada en la lista de miembros. |
| Rol modificado | Permisos añadidos y retirados, junto con los valores anteriores y nuevos de las propiedades modificadas. |

Por ejemplo, si un rol pierde la excepción que le permitía enviar mensajes, el registro muestra **Permisos retirados**. Si el canal pasa a prohibirle enviar mensajes de forma explícita, muestra **Denegados**. Al retirar una excepción, el acceso depende de los demás permisos aplicables.

Activa **Auditoría** y concede **Ver el registro de auditoría** para mostrar el responsable y el motivo cuando estén disponibles. El bot intenta vincular los eventos cercanos en el tiempo. Si hay varias coincidencias o la información llega tarde, consulta la entrada de auditoría por separado.

### Contenido y adjuntos

1. Activa **Message Content Intent** en Discord.
2. Configura `MESSAGE_CONTENT=true` y reinicia el bot.
3. En **Registros**, activa **Mensajes** y la captura de texto. Habilita la copia de archivos solo si la necesitas.

> [!NOTE]
> La caché compartida conserva hasta 250 mensajes durante unos 30 minutos y se vacía al reiniciar. Los adjuntos tienen un límite de 1 MiB por archivo y 8 MiB en caché. Los enlaces pueden caducar. Los textos largos y borrados masivos pueden llegar en un TXT. Bajo carga se envían resúmenes y pueden omitirse eventos.

Informa a los miembros sobre la captura de contenido y limita el acceso a los canales de registro. Las copias ya enviadas a Discord permanecen allí aunque se vacíe la caché local.

## Actualización y copias de seguridad

Detén el proceso y respalda `.env`, `data/app.db` y `uploads/`. Si configuraste `DATA_DIR`, usa esa ubicación para la base. Conserva estos archivos al actualizar.

```bash
git pull --ff-only
npm install --omit=dev
npm start
```

Al abrir una base antigua, el bot importa las configuraciones de `GuildConfig` que aún no tengan una entrada en `settings`. La tabla original se conserva.

## Problemas frecuentes

| Síntoma | Qué revisar |
| --- | --- |
| Discord rechaza `redirect_uri` | Compara el protocolo, dominio, puerto y ruta de `CALLBACK_URL` con la URL registrada en OAuth2. |
| El servidor no aparece | Comprueba `GUILD_IDS`, los permisos de tu cuenta y vuelve a iniciar sesión. |
| El bot no conecta tras activar el historial | Revisa los intents de Discord y el valor de `MESSAGE_CONTENT`. |
| Un rol no aparece o no se asigna | Revisa la jerarquía del bot y la del administrador que configura el rol. |
| Los registros no llegan | Comprueba el canal, los permisos y la categoría. Marca **Comprobar o reparar webhook** y guarda. |
| Falta el contenido anterior | El mensaje puede ser anterior al arranque, haber salido de la caché o haberse enviado sin la captura activa. |

## Licencia

Distribuido bajo la [licencia MIT](LICENSE).
