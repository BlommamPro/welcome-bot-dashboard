import { AuditLogEvent, Events, ChannelType, type Client, type Guild, type GuildMember, type Webhook } from 'discord.js';
import { allowed, configs } from '../../../shared/src/index.ts';

const hooks = new Map<string, Webhook>();
const pending = new Set<string>();
import { item, styles, type LogItem } from '../../../shared/src/logStyles.ts';
const queues = new Map<string,LogItem[]>();

export function formatLog(entry:LogItem, cfg:Settings) {
  const [,icon,title,color] = styles[entry.kind];
  const custom = cfg.logStyles[entry.kind];
  if (entry.fields.Aviso) return {title:'⚠️  Registro parcial',color:0xf59e0b,fields:[{name:'Aviso',value:entry.fields.Aviso,inline:false}],timestamp:new Date().toISOString()};
  const fields = Object.entries(entry.fields).map(([name,value])=>({
    name, value:value.length>1024 ? value.slice(0,1000)+'…' : value || 'Sin datos',
    inline:!['Antes','Después','Contenido eliminado','Motivo'].includes(name)
  }));
  return {
    title:(custom?.icon || icon)+'  '+(custom?.title || title),
    color:parseInt((custom?.color || color).slice(1),16),
    fields, timestamp:new Date(entry.time ?? Date.now()).toISOString()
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
      const embed = formatLog(entry,now);
      const length = embed.title.length + embed.fields.reduce((n,f)=>n+f.name.length+f.value.length,0);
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

export async function provision(guild: Guild, member: GuildMember, id: string, group = '') {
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
    const hook = owned ?? await ch.createWebhook({name}).catch(()=>{ throw Error('No se pudo crear el webhook. Revisa los permisos y el límite del canal.'); });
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

export function installLogs(c:Client) {
  c.on(Events.GuildAuditLogEntryCreate,(e,g)=>{
    const action=AuditLogEvent[e.action] ?? String(e.action);
    const fields:Record<string,string>={Acción:auditNames[action] || action, Responsable:user(e.executorId),
      Objetivo:e.targetId ? (action.startsWith('Member') ? user(e.targetId) : e.targetId) : 'Sin ID'};
    if(e.reason) fields.Motivo=e.reason.slice(0,500);
    const names:Record<string,string>={name:'Nombre',nick:'Apodo',topic:'Tema',color:'Color',permissions:'Permisos',
      communication_disabled_until:'Aislamiento', '$add':'Roles añadidos','$remove':'Roles retirados'};
    const changes=e.changes || [];
    if(changes.length) {
      for(const [side,label] of [['old','Antes'],['new','Después']] as const)
        fields[label]=changes.map(x=>(names[x.key] || x.key)+' · '+auditValue(x[side])).join('\n');
    }
    logEvent(g,item('audit',fields));
  });
  c.on(Events.GuildMemberAdd,m=>logEvent(m.guild,item('join',{Miembro:user(m.id),Cuenta:m.user.tag})));
  c.on(Events.GuildMemberRemove,m=>logEvent(m.guild,item('leave',{Miembro:user(m.id),Cuenta:m.user.tag})));
  c.on(Events.GuildMemberUpdate,(a,b)=>{
    const Miembro=user(b.id);
    if(a.nickname!==b.nickname) logEvent(b.guild,item('nick',{Miembro,Antes:a.partial?'Sin datos':a.nickname||'Sin apodo',Después:b.nickname||'Sin apodo'}));
    if(!a.partial) for(const r of a.roles.cache.difference(b.roles.cache).values()) {
      const added=b.roles.cache.has(r.id);
      logEvent(b.guild,item(added?'grant':'revoke',{Miembro,Rol:'<@&'+r.id+'>',Antes:added?'Sin el rol':'Con el rol',Después:added?'Con el rol':'Sin el rol'}));
    }
    if(a.communicationDisabledUntilTimestamp!==b.communicationDisabledUntilTimestamp)
      logEvent(b.guild,item('mute',{Miembro,Antes:a.partial?'Sin datos':until(a.communicationDisabledUntilTimestamp),Después:until(b.communicationDisabledUntilTimestamp)}));
  });
  c.on(Events.GuildBanAdd,b=>logEvent(b.guild,item('ban',{Usuario:user(b.user.id),Motivo:b.reason||'Sin motivo disponible'})));
  c.on(Events.GuildBanRemove,b=>logEvent(b.guild,item('unban',{Usuario:user(b.user.id)})));
  watchMessages(c,logEvent,(guild,cfg,entry,files)=>deliver(guild,'messages',route(cfg,'messages').hook,[entry],files));
  c.on(Events.VoiceStateUpdate,(a,b)=>{
    if(a.channelId!==b.channelId) logEvent(b.guild,item(!a.channelId?'connect':!b.channelId?'disconnect':'move',
      {Miembro:user(b.id),Antes:channel(a.channelId),Después:channel(b.channelId)}));
  });
  c.on(Events.ChannelCreate,ch=>logEvent(ch.guild,item('channelNew',{Canal:channel(ch.id),Nombre:ch.name})));
  c.on(Events.ChannelDelete,ch=>{if('guild' in ch) logEvent(ch.guild,item('channelDelete',{Nombre:ch.name,ID:ch.id}));});
  c.on(Events.ChannelUpdate,(a,b)=>{
    if(!('guild' in b) || !('guild' in a)) return;
    const fields:Record<string,string>={Canal:channel(b.id)};
    if(a.name!==b.name) {fields.Antes=a.name;fields.Después=b.name;}
    else if('topic' in a && 'topic' in b && a.topic!==b.topic) {
      fields.Antes=a.topic||'Sin tema';fields.Después=b.topic||'Sin tema';
    } else fields.Detalle='Consulta la auditoría para ver el cambio.';
    logEvent(b.guild,item('channelEdit',fields));
  });
  c.on(Events.GuildRoleCreate,r=>logEvent(r.guild,item('roleNew',{Rol:r.name,ID:r.id})));
  c.on(Events.GuildRoleDelete,r=>logEvent(r.guild,item('roleDelete',{Rol:r.name,ID:r.id})));
  c.on(Events.GuildRoleUpdate,(a,b)=>{
    const fields:Record<string,string>={Rol:'<@&'+b.id+'>'};
    const changes=[['Nombre',a.name,b.name],['Color',a.hexColor,b.hexColor],['Posición',a.position,b.position],
      ['Permisos',a.permissions.toArray().join(', '),b.permissions.toArray().join(', ')]].filter(row=>row[1]!==row[2]);
    if(changes.length) {
      fields.Antes=changes.map(row=>row[0]+' · '+row[1]).join('\n');
      fields.Después=changes.map(row=>row[0]+' · '+row[2]).join('\n');
    }
    logEvent(b.guild,item('roleEdit',fields));
  });
  c.on(Events.ThreadCreate,t=>logEvent(t.guild,item('threadNew',{Hilo:t.name,Canal:channel(t.parentId)})));
  c.on(Events.ThreadDelete,t=>logEvent(t.guild,item('threadDelete',{Hilo:t.name,ID:t.id})));
  c.on(Events.GuildEmojiCreate,e=>logEvent(e.guild,item('emojiNew',{Emoji:e.name||e.id})));
  c.on(Events.GuildEmojiDelete,e=>logEvent(e.guild,item('emojiDelete',{Emoji:e.name||e.id})));
  c.on(Events.GuildUpdate,(a,b)=>logEvent(b,item('server',a.name!==b.name?{Antes:a.name,Después:b.name}:{Servidor:b.name})));
  c.on(Events.InviteCreate,i=>{if(i.guild && 'members' in i.guild) logEvent(i.guild,item('inviteNew',{Canal:channel(i.channelId),Responsable:user(i.inviterId)}));});
  c.on(Events.InviteDelete,i=>{if(i.guild && 'members' in i.guild) logEvent(i.guild,item('inviteDelete',{Canal:channel(i.channelId)}));});
}
