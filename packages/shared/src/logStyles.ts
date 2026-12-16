export const styles = {
  join:['members','👋','Un usuario se ha unido','#2ecc71'],
  leave:['members','🚪','Un usuario ha salido','#f87171'],
  nick:['members','🏷️','Cambio de apodo','#60a5fa'],
  grant:['roles','➕','Rol añadido al usuario','#34d399'],
  revoke:['roles','➖','Rol retirado del usuario','#fb923c'],
  roleNew:['roles','🎭','Rol creado','#14b8a6'],
  roleEdit:['roles','🎨','Rol modificado','#ad87ff'],
  roleDelete:['roles','❌','Rol eliminado','#e11d48'],
  ban:['moderation','🔨','Usuario baneado','#dc2626'],
  unban:['moderation','🔓','Baneo retirado','#22c55e'],
  mute:['moderation','⏳','Aislamiento actualizado','#f59e0b'],
  edit:['messages','✏️','Mensaje editado','#facc15'],
  delete:['messages','🗑️','Mensaje eliminado','#ef4444'],
  bulk:['messages','🧹','Eliminación masiva','#be123c'],
  connect:['voice','🎙️','Entrada a voz','#06b6d4'],
  disconnect:['voice','🔇','Salida de voz','#f97316'],
  move:['voice','🔀','Cambio de sala','#3b82f6'],
  channelNew:['channels','📢','Canal creado','#10b981'],
  channelEdit:['channels','🛠️','Canal actualizado','#818cf8'],
  channelPermissions:['channels','🔐','Permisos del canal actualizados','#2498ff'],
  channelDelete:['channels','💥','Canal eliminado','#f43f5e'],
  threadNew:['channels','🧵','Hilo creado','#22d3ee'],
  threadDelete:['channels','✂️','Hilo eliminado','#fb7185'],
  emojiNew:['server','😄','Emoji añadido','#84cc16'],
  emojiDelete:['server','😶','Emoji eliminado','#ea580c'],
  server:['server','🏠','Servidor actualizado','#6366f1'],
  inviteNew:['server','🔗','Invitación creada','#0ea5e9'],
  inviteDelete:['server','⛓️','Invitación eliminada','#e879f9'],
  panel:['panel','⚙️','Configuración guardada','#9767ff'],
  audit:['audit','🔎','Auditoría de Discord','#d946ef'],
} as const;

export type LogKind = keyof typeof styles;
export type LogItem = {kind:LogKind, fields:Record<string,string>, time?:number, avatar?:string, auditKey?:string};
export function item(kind:LogKind, fields:Record<string,string>):LogItem {
  return {kind,fields,time:Date.now()};
}
