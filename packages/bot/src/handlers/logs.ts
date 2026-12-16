import { channelInfo, channelChanges } from './channelLogs.ts';
import { AuditLogEvent, Events, ChannelType, type Client, type Guild, type GuildMember, type Role, type Webhook } from 'discord.js';
import { allowed, configs } from '../../../shared/src/index.ts';

const hooks = new Map<string, Webhook>();
const pending = new Set<string>();
import { item, styles, type LogItem } from '../../../shared/src/logStyles.ts';
const queues = new Map<string,LogItem[]>();

const auditTrail = new Map<string,{time:number,actor:string,reason:string}[]>();
function recordAudit(key:string,time:number,actor:string,reason:string) {
  const events = (auditTrail.get(key) ?? []).filter(e=>Date.now()-e.time<5000);
  if (auditTrail.size>=200) auditTrail.delete(auditTrail.keys().next().value!);
  auditTrail.set(key,[...events.slice(-2),{time,actor,reason}]);
}
const relative = (time:number) => '<t:'+Math.floor(time/1000)+':R>';
const code = (value:string) => '`'+value+'`';

export function formatLog(entry:LogItem, cfg:Settings, guild?:Guild) {
  const [,icon,title,color] = styles[entry.kind];
  const custom = cfg.logStyles[entry.kind];
  const values = {...entry.fields};
  const time = entry.time ?? Date.now();
  const subject = values.Miembro || values.Usuario || values.Autor || values.Objetivo || '';
  const id = subject.match(/<@!?(\d+)>/)?.[1];
  const member = id ? guild?.members.cache.get(id) : undefined;
  const account = member?.user ?? (id ? guild?.client.users.cache.get(id) : undefined);
  const thumbnail = entry.avatar || member?.displayAvatarURL({size:128}) || account?.displayAvatarURL({size:128});
  if (entry.auditKey && guild && cfg.logGroups.split(',').includes('audit')) {
    const matches = auditTrail.get(guild.id+':'+entry.auditKey)?.filter(e=>Math.abs(time-e.time)<2500);
    if (matches?.length===1) {
      values.Responsable = user(matches[0].actor);
      if (matches[0].reason) values.Motivo = matches[0].reason;
    }
  }
  const actorId = values.Responsable?.match(/<@(\d+)>/)?.[1];
  const actor = actorId ? guild?.client.users.cache.get(actorId) : undefined;
  const lines:string[]=[];
  const fields:{name:string,value:string,inline:boolean}[]=[];
  for (const [key,raw] of Object.entries(values)) {
    let name=key, value=raw || 'Sin datos';
    if (['Antes','Después','Contenido eliminado','Permisos','Permisos añadidos','Permitidos','Denegados','Permisos retirados','Denegaciones retiradas'].includes(key)) {
      fields.push({name,value:value.length>1024?value.slice(0,1000)+'…':value,inline:false});
      continue;
    }
    if (key==='Cuenta' && id) continue;
    if (id && ['Miembro','Usuario','Autor','Objetivo'].includes(key)) {
      name = key==='Autor'?'Autor del mensaje':key==='Objetivo'?key:'Usuario';
      const tag = values.Cuenta || account?.tag;
      value = tag ? '@'+tag+' (<@'+id+'>)' : '<@'+id+'>';
    }
    if (key==='Canal') {
      const channelId=value.match(/<#(\d+)>/)?.[1];
      const ch=channelId && guild?.channels.cache.get(channelId);
      if (ch) value=ch.name+' ('+value+')';
    }
    if (key==='Mensaje') name='ID del mensaje';
    if (key==='Responsable' && actorId) value='<@'+actorId+'>';
    if (key==='ID') value=code(value);
    lines.push('> **'+name+'** '+value.replace(/[\r\n]+/g,' ').slice(0,520));
    if (id && ['Miembro','Usuario','Autor','Objetivo'].includes(key)) lines.push('> **ID** '+code(id));
  }
  return {
    title:values.Aviso?'⚠️ Registro parcial':(custom?.icon || icon)+'  '+(custom?.title || title),
    color:values.Aviso?0xf59e0b:parseInt((custom?.color || color).slice(1),16),
    description:lines.join('\n').slice(0,2900),
    thumbnail:thumbnail ? {url:thumbnail} : undefined,
    footer:actor ? {text:actor.tag,icon_url:actor.displayAvatarURL({size:64})} :
      actorId ? {text:'Responsable · '+actorId} : undefined,
    fields,timestamp:new Date(time).toISOString()
  };
}
import { watchMessages } from './messageHistory.ts';
import type { Settings } from '../../../shared/src/index.ts';

function route(cfg: Settings, group: string) {
  return cfg.logRoutes[group] ?? {channel:cfg.logChannel,hook:cfg.logHook};
}

async function deliver(guild: Guild, group: string, target: string, entries: LogItem[],
  files: {attachment:Buffer,name:string}[] = []) {
  const now = configs.get(guild.id);
  if (!now?.logsEnabled || !now.logGroups.split(',').includes(group)) return;
  const current = route(now,group);
  if (!target || current.hook !== target || (files.length && !now.logContent)) return;
  try {
    let hook = hooks.get(target);
    if (!hook) hook = await guild.client.fetchWebhook(target);
    if (!hook.token || hook.channelId !== current.channel || hook.guildId !== guild.id) return;
    if (hooks.size >= 64) hooks.delete(hooks.keys().next().value!);
    hooks.set(target,hook);
    const embeds:ReturnType<typeof formatLog>[] = [];
    let size = 0;
    const flush = () => hook!.send({username:now.logName, allowedMentions:{parse:[]}, files, embeds:embeds.splice(0)});
    for (const entry of entries) {
      const embed = formatLog(entry,now,guild);
      const length = embed.title.length + embed.description.length + (embed.footer?.text.length ?? 0) + embed.fields.reduce((n,f)=>n+f.name.length+f.value.length,0);
      if (embeds.length && (embeds.length===10 || size+length>5900)) {
        await flush();
        size = 0;
      }
      embeds.push(embed);
      size += length;
    }
    if (embeds.length) await flush();
  } catch {
    hooks.delete(target);
    console.warn('No se pudo enviar el registro de',guild.id,group);
  }
}

export async function provision(guild: Guild, member: GuildMember, id: string, group = '', profile?: {name:string,avatar:Buffer|null}) {
  const ch = guild.channels.cache.get(id);
  if (!ch || ch.type !== ChannelType.GuildText || !ch.permissionsFor(member).has(['ManageWebhooks','ViewChannel','SendMessages'])
    || !ch.permissionsFor(guild.members.me!).has(['ManageWebhooks','ViewChannel'])) {
    throw Error('Revisa el canal y los permisos para gestionar webhooks.');
  }
  if (pending.has(guild.id)) throw Error('Ya hay un cambio en curso.');
  pending.add(guild.id);
  try {
    const cfg = configs.get(guild.id);
    const old = group ? cfg?.logRoutes[group]?.hook : cfg?.logHook;
    const name = group ? 'WelcomeBots Logs · '+group : 'WelcomeBots Logs';
    const list = await ch.fetchWebhooks().catch(()=>{ throw Error('No se pudieron consultar los webhooks del canal.'); });
    const owned = list.find(w => w.owner?.id === guild.client.user.id && w.token &&
      (w.id === old || w.name === name));
    const hook = await (owned
      ? profile ? owned.edit(profile) : Promise.resolve(owned)
      : ch.createWebhook(profile ?? {name})).catch(()=>{
        throw Error('No se pudo actualizar el webhook. Revisa nombre, imagen, permisos y límite del canal.');
      });
    if (hooks.size >= 64) hooks.delete(hooks.keys().next().value!);
    hooks.set(hook.id,hook);
    return hook.id;
  } finally { pending.delete(guild.id); }
}

export function logEvent(guild: Guild, entry: LogItem) {
  const group = styles[entry.kind][0];
  if (!allowed.has(guild.id)) return;
  const cfg = configs.get(guild.id);
  if (!cfg?.logsEnabled || !cfg.logGroups.split(',').includes(group)) return;
  const key = guild.id+':'+group;
  let queue = queues.get(key);
  if (!queue) {
    queue = [];
    queues.set(key,queue);
    const target = route(cfg,group).hook;
    setTimeout(() => {
      queues.delete(key);
      void deliver(guild,group,target,queue!);
    },2000).unref();
  }
  if (queue.length < 14) queue.push(entry);
  else if (queue.length===14) queue.push(item(entry.kind,{Aviso:'Se omitieron eventos por volumen.'}));
}

const user = (id:string|null) => id ? '<@'+id+'> · '+id : 'No identificado';
const channel = (id:string|null) => id ? '<#'+id+'>' : 'Fuera de voz';
const until = (time:number|null) => time ? '<t:'+Math.floor(time/1000)+':f>' : 'Sin aislamiento';
const auditNames:Record<string,string> = {
  MemberKick:'Expulsión', MemberBanAdd:'Baneo', MemberBanRemove:'Baneo retirado',
  MemberUpdate:'Cambio de miembro', MemberRoleUpdate:'Cambio de roles', MessageDelete:'Mensaje eliminado',
  MessageBulkDelete:'Eliminación masiva', ChannelCreate:'Canal creado', ChannelUpdate:'Canal modificado',
  ChannelDelete:'Canal eliminado', RoleUpdate:'Rol modificado', RoleCreate:'Rol creado',
  RoleDelete:'Rol eliminado', GuildUpdate:'Servidor modificado', MemberMove:'Movimiento de voz',
  MemberDisconnect:'Desconexión de voz', InviteCreate:'Invitación creada', InviteDelete:'Invitación eliminada'
};
function auditValue(value:unknown):string {
  if (value==null) return 'Sin valor';
  if (Array.isArray(value)) return value.map(a=>a?.name || a?.id || String(a)).join(', ');
  return typeof value==='object' ? 'Configuración compleja' : String(value);
}

const yesNo = (value:boolean) => value ? 'Sí' : 'No';

export function roleLog(role:Role, previous?:Role, deleted=false):LogItem {
  const fields:Record<string,string>={Nombre:role.name,ID:role.id};
  if (!previous) {
    Object.assign(fields,{Color:role.hexColor,Posición:String(role.rawPosition),
      Mencionable:yesNo(role.mentionable),'Mostrar por separado':yesNo(role.hoist),
      Permisos:role.permissions.toArray().join(', ') || 'Sin permisos explícitos'});
    return {...item(deleted?'roleDelete':'roleNew',fields),auditKey:role.id+(deleted?':RoleDelete':':RoleCreate')};
  }
  const changes=[
    ['Nombre',previous.name,role.name],['Color',previous.hexColor,role.hexColor],
    ['Posición',previous.rawPosition,role.rawPosition],
    ['Mencionable',yesNo(previous.mentionable),yesNo(role.mentionable)],
    ['Mostrar por separado',yesNo(previous.hoist),yesNo(role.hoist)],
    ['Icono',previous.icon || previous.unicodeEmoji || 'Sin icono',role.icon || role.unicodeEmoji || 'Sin icono']
  ].filter(row=>row[1]!==row[2]);
  if (changes.length) {
    fields.Antes=changes.map(row=>row[0]+' · '+row[1]).join('\n');
    fields.Después=changes.map(row=>row[0]+' · '+row[2]).join('\n');
  }
  const before=previous.permissions.toArray(), after=role.permissions.toArray();
  const added=after.filter(p=>!before.includes(p)), removed=before.filter(p=>!after.includes(p));
  if (added.length) fields['Permisos añadidos']=added.join(', ');
  if (removed.length) fields['Permisos retirados']=removed.join(', ');
  return {...item('roleEdit',fields),auditKey:role.id+':RoleUpdate'};
}

export function installLogs(c:Client) {
  c.on(Events.GuildAuditLogEntryCreate,(e,g)=>{
    const action=AuditLogEvent[e.action] ?? String(e.action);
    const fields:Record<string,string>={Acción:auditNames[action] || action, Responsable:user(e.executorId),
      Objetivo:e.targetId ? (action.startsWith('Member') ? user(e.targetId) : e.targetId) : 'Sin ID'};
    if(e.reason) fields.Motivo=e.reason.slice(0,500);
    const names:Record<string,string>={name:'Nombre',nick:'Apodo',topic:'Tema',color:'Color',permissions:'Permisos',
      communication_disabled_until:'Aislamiento', '$add':'Roles añadidos','$remove':'Roles retirados'};
    const changes=e.changes || [];
    if (allowed.has(g.id) && e.targetId && e.executorId && configs.get(g.id)?.logGroups.split(',').includes('audit')) {
      const remember = (suffix:string) => recordAudit(g.id+':'+e.targetId+':'+suffix,e.createdTimestamp,e.executorId!,e.reason||'');
      if (['ChannelCreate','ChannelDelete','ChannelUpdate','RoleCreate','RoleDelete','RoleUpdate'].includes(action)) remember(action);
      if (action.startsWith('ChannelOverwrite') && e.extra && 'id' in e.extra) remember('overwrite:'+e.extra.id);
      for (const change of changes) {
        if ((change.key==='$add'||change.key==='$remove') && Array.isArray(change.new)) {
          for (const role of change.new) remember((change.key==='$add'?'grant:':'revoke:')+role.id);
        }
        if (change.key==='communication_disabled_until') remember('mute:'+ (change.new ? Date.parse(String(change.new)) : 0));
        if (action==='ChannelUpdate' && change.key==='name') remember('name:'+change.new);
      }
    }
    if(changes.length) {
      for(const [side,label] of [['old','Antes'],['new','Después']] as const)
        fields[label]=changes.map(x=>(names[x.key] || x.key)+' · '+auditValue(x[side])).join('\n');
    }
    logEvent(g,item('audit',fields));
  });
  c.on(Events.GuildMemberAdd,m=>logEvent(m.guild,{
    ...item('join',{Miembro:user(m.id),Cuenta:m.user.tag,'Cuenta creada':relative(m.user.createdTimestamp),Miembros:String(m.guild.memberCount)}),
    avatar:m.displayAvatarURL({size:128})
  }));
  c.on(Events.GuildMemberRemove,m=>logEvent(m.guild,{
    ...item('leave',{Miembro:user(m.id),Cuenta:m.user.tag,'Cuenta creada':relative(m.user.createdTimestamp),
      ...(m.joinedTimestamp ? {'Se unió':relative(m.joinedTimestamp)} : {}),Miembros:String(m.guild.memberCount)}),
    avatar:m.user.displayAvatarURL({size:128})
  }));
  c.on(Events.GuildMemberUpdate,(a,b)=>{
    const Miembro=user(b.id);
    if(a.nickname!==b.nickname) logEvent(b.guild,item('nick',{Miembro,Antes:a.partial?'Sin datos':a.nickname||'Sin apodo',Después:b.nickname||'Sin apodo'}));
    if(!a.partial) for(const r of a.roles.cache.difference(b.roles.cache).values()) {
      const added=b.roles.cache.has(r.id);
      const kind=added?'grant':'revoke';
      logEvent(b.guild,{...item(kind,{Miembro,[added?'Rol añadido':'Rol retirado']:'<@&'+r.id+'>'}),
        auditKey:b.id+':'+kind+':'+r.id, avatar:b.displayAvatarURL({size:128})});
    }
    if(a.communicationDisabledUntilTimestamp!==b.communicationDisabledUntilTimestamp) {
      const expiry=b.communicationDisabledUntilTimestamp;
      const active=expiry && expiry>Date.now();
      logEvent(b.guild,{...item('mute',{Miembro,Estado:active?'Aislamiento activo':'Aislamiento finalizado',
        ...(active ? {'Tiempo restante':relative(expiry),'Expiración':until(expiry)} : {}),
        Antes:a.partial?'Sin datos':until(a.communicationDisabledUntilTimestamp),Después:until(expiry)}),
        auditKey:b.id+':mute:'+(expiry||0),avatar:b.displayAvatarURL({size:128})});
    }
  });
  c.on(Events.GuildBanAdd,b=>logEvent(b.guild,item('ban',{Usuario:user(b.user.id),Motivo:b.reason||'Sin motivo disponible'})));
  c.on(Events.GuildBanRemove,b=>logEvent(b.guild,item('unban',{Usuario:user(b.user.id)})));
  watchMessages(c,logEvent,(guild,cfg,entry,files)=>deliver(guild,'messages',route(cfg,'messages').hook,[entry],files));
  c.on(Events.VoiceStateUpdate,(a,b)=>{
    if(a.channelId!==b.channelId) logEvent(b.guild,item(!a.channelId?'connect':!b.channelId?'disconnect':'move',
      {Miembro:user(b.id),Antes:channel(a.channelId),Después:channel(b.channelId)}));
  });
  c.on(Events.ChannelCreate,ch=>logEvent(ch.guild,{...item('channelNew',channelInfo(ch)),auditKey:ch.id+':ChannelCreate'}));
  c.on(Events.ChannelDelete,ch=>{
    if ('guild' in ch) logEvent(ch.guild,{...item('channelDelete',channelInfo(ch)),auditKey:ch.id+':ChannelDelete'});
  });
  c.on(Events.ChannelUpdate,(a,b)=>{
    if (!('guild' in b) || !('guild' in a) || !allowed.has(b.guild.id)) return;
    for (const change of channelChanges(a,b)) logEvent(b.guild,change);
  });
  c.on(Events.GuildRoleCreate,r=>logEvent(r.guild,roleLog(r)));
  c.on(Events.GuildRoleDelete,r=>logEvent(r.guild,roleLog(r,undefined,true)));
  c.on(Events.GuildRoleUpdate,(a,b)=>logEvent(b.guild,roleLog(b,a)));
  c.on(Events.ThreadCreate,t=>logEvent(t.guild,item('threadNew',{Hilo:t.name,Canal:channel(t.parentId)})));
  c.on(Events.ThreadDelete,t=>logEvent(t.guild,item('threadDelete',{Hilo:t.name,ID:t.id})));
  c.on(Events.GuildEmojiCreate,e=>logEvent(e.guild,item('emojiNew',{Emoji:e.name||e.id})));
  c.on(Events.GuildEmojiDelete,e=>logEvent(e.guild,item('emojiDelete',{Emoji:e.name||e.id})));
  c.on(Events.GuildUpdate,(a,b)=>logEvent(b,item('server',a.name!==b.name?{Antes:a.name,Después:b.name}:{Servidor:b.name})));
  c.on(Events.InviteCreate,i=>{if(i.guild && 'members' in i.guild) logEvent(i.guild,item('inviteNew',{Canal:channel(i.channelId),Responsable:user(i.inviterId)}));});
  c.on(Events.InviteDelete,i=>{if(i.guild && 'members' in i.guild) logEvent(i.guild,item('inviteDelete',{Canal:channel(i.channelId)}));});
}
