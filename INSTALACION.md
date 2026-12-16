# Instalación de WelcomeBots

1. Elige Node.js 24 y abre la raíz del proyecto. Instala con `npm install --omit=dev`. Usa `index.js` como archivo de inicio o ejecuta `npm start`.
2. Antes de arrancar, copia `.env.example` a `.env` o configura las variables en el panel. Usa el token y el ID de tu aplicación de Discord en DISCORD_TOKEN y CLIENT_ID. En GUILD_IDS pon únicamente los IDs de tus servidores, separados por comas. Activa Server Members Intent en Discord Developer Portal. Desactiva Public Bot si quieres restringir quién puede invitarlo.
3. Para el panel usa el puerto asignado en PORT y la URL HTTPS pública seguida de /auth/discord/callback en CALLBACK_URL. Registra la misma dirección en OAuth2 de Discord. Configura CLIENT_SECRET y una SESSION_SECRET aleatoria y privada. Si el host no ofrece acceso web, usa DASHBOARD=false. En ese modo puedes configurar los servidores localmente y copiar la base con ambos procesos detenidos.
4. Para conservar los datos, detén el bot anterior y respalda y copia data/app.db y uploads/ antes de iniciar. SQLite importa GuildConfig una vez por servidor y guarda los cambios en settings. Sin archivos previos se crea una base vacía. Comprueba que el host conserve ambas carpetas al reiniciar y al actualizar. Mantén copias externas.
5. Invita el bot con los permisos que necesites para enviar mensajes, insertar enlaces, adjuntar archivos, gestionar roles y consultar invitaciones. Coloca su rol encima de los roles que asigna. El panel requiere permiso de gestionar el servidor. Usa /config y /test para comprobar los canales. La prueba publica el mensaje sin asignar roles ni enviar mensajes privados.

## Actualizar WelcomeBots

Con el bot detenido, respalda .env, data/ y uploads/. Actualiza el código del repositorio. Conserva las tres rutas privadas. No copies .env.example sobre .env. Instala las dependencias con npm install --omit=dev. Arranca con Node.js 24 y abre el panel. Si aparece la interfaz anterior, pulsa Ctrl + F5.

El tema se guarda en el navegador. Las tarjetas, mensajes y automatizaciones se guardan por servidor. En Tarjeta, selecciona la composición antes de mover capas, ya que cambiarla restablece posiciones. Copiar diseño conserva los textos y la imagen de destino. Guarda antes de probar en Discord. Para activar los roles diferidos, configura y publica el botón de verificación. El seguimiento de invitaciones es aproximado.

## Estudio

Elige Bienvenida o Despedida. Selecciona una plantilla o una capa y arrástrala sobre la tarjeta. Las flechas desplazan un píxel y Mayús + flecha desplaza diez. El imán ajusta al centro horizontal. Usa Ctrl + Z o Ctrl + Y para deshacer o rehacer durante la edición. Al pasar a Configuración se cierra el historial temporal. El botón PNG genera una muestra en el servidor, sin publicar en Discord. Puede haber pequeñas diferencias de tipografía entre el navegador y el PNG.

Guarda los cambios para aplicarlos al bot. Configuración permite activar los mensajes, elegir sus canales y ajustar las automatizaciones. Los datos del resumen corresponden a la última carga del panel. El editor utiliza la memoria del navegador para el lienzo y trabaja con una sola instancia de Node.js en el host.

## Si más adelante se abre al público

El modo actual sigue restringido a GUILD_IDS. Para una versión pública separaría el registro de servidores de la lista privada y daría de alta cada servidor con todos los envíos desactivados. Comprobaría permisos de administración en cada cambio y limitaría los roles y canales a los que puedan gestionar tanto el bot como el administrador. Pediría solo los permisos de las funciones habilitadas.

Antes de abrir invitaciones añadiría cuotas por servidor y usuario, límites de píxeles para imágenes antes de decodificar, caducidad de archivos y sesiones, protección CSRF y registro de cambios. Publicaría una política de privacidad y un mecanismo de borrado al abandonar el servidor. Probaría la carga con varios servidores simultáneos antes de aumentar el cupo. Para varias instancias movería las sesiones y configuraciones a un servicio compartido y las imágenes a almacenamiento de objetos. No asumiría que 512 MB bastan para uso público sin límites.

## Registros y Components V2

En Configuración → Registros elige un canal de texto privado, selecciona eventos y activa el envío. Para crear el webhook, tanto tú como el bot necesitáis Gestionar webhooks y acceso al canal. El bot necesita Ver registro de auditoría para identificar responsables. Activa esta categoría por separado si quieres ver las acciones administrativas además de los eventos normales. Si borras el webhook, pulsa Comprobar o reparar y guarda. Solo se persiste su identificador. Al cambiar de canal o desactivar el módulo, el webhook anterior queda inactivo para el bot y puedes retirarlo desde Discord.

El canal general se usa para todas las categorías sin destino propio. Puedes dejarlo vacío si cada categoría activa tiene un canal. Cada destino específico crea o reutiliza un webhook del bot para esa categoría, incluso al compartir canal. Usa canales restringidos al equipo autorizado. Los eventos simples se agrupan cada dos segundos con un máximo de 14 por categoría. No hay reintentos de lotes fallidos.

Para capturar contenido, activa Message Content Intent en Discord Developer Portal → Bot, añade MESSAGE_CONTENT=true a las variables de entorno y reinicia. En Configuración → Registros marca Mensajes y Guardar texto anterior. Opcionalmente activa Copiar archivos. Informa a tus miembros de la política de registro. Los mensajes reenviados a Discord permanecen allí hasta que se eliminen.

La caché global mantiene hasta 250 mensajes recientes durante unos 30 minutos. Se vacía al reiniciar. Solo se recupera lo observado con la opción activa. Los archivos se descargan desde el CDN de Discord con dos descargas simultáneas, hasta 1 MiB por archivo y 8 MiB en caché. Si no hay copia disponible quedan metadatos y enlaces que pueden caducar. Las ediciones extensas y los borrados masivos usan TXT. Se adjuntan hasta diez archivos por envío contando el TXT. Con tres envíos detallados en curso se pasa a resúmenes. No se escribe contenido en disco.

En Configuración → Bienvenida o Despedida → Embed activa V2 para usar botones de enlace, galería, miniatura, separador y posición de la tarjeta. Usa enlaces HTTPS directos de imágenes. Guarda y pulsa Probar en General. Los mensajes clásicos se mantienen por defecto. La opción V2 no modifica mensajes publicados anteriormente.

## Personalización de entradas y salidas

En General puedes añadir hasta diez mensajes alternativos, uno por línea. El selector permite revisar cada opción. Al enviar, el bot elige al azar entre el mensaje principal y las alternativas no vacías. El modo texto simple tiene prioridad sobre V2 y admite tarjeta opcional. En Textos puedes personalizar el nombre de la tarjeta. Usa {display} para el nombre visible, {id} para el ID del usuario, {serverId} para el del servidor y {date} para la fecha UTC. El contador incluye Registros y refleja los cambios del formulario. Guarda para aplicarlos.

## Apariencia de los registros

Ve a Configuración → Registros → Eventos y destinos. Bajo cada categoría abre Personalizar eventos. Cada acción tiene título, icono y color propios en lugar del color global anterior. Restablecer recupera los valores originales de esa acción. Pulsa Guardar cambios para aplicar la configuración del servidor.

Los eventos se presentan en embeds independientes, incluso al agruparlos en un envío. Activa Auditoría y concede Ver registro de auditoría para consultar responsables y motivos. El autor de un mensaje eliminado puede ser distinto de quien lo borró. El bot mantiene la auditoría separada para evitar atribuciones incorrectas. Los campos Antes y Después dependen de los datos de Discord y de la caché disponible.

Los registros agrupan los datos destacados y muestran los cambios en bloques separados. El avatar y el pie dependen de los datos disponibles. Con Auditoría activa, el bot busca una coincidencia única de servidor, objetivo, acción y cambio en una ventana de 2,5 segundos para roles de miembros, cambios de nombre de canal y aislamiento. Es una correlación aproximada. Si la auditoría llega tarde o hay varias coincidencias, consulta el registro de auditoría independiente.
