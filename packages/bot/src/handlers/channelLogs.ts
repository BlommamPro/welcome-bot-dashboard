import { ChannelType, OverwriteType, PermissionsBitField, type GuildChannel } from 'discord.js';
import { item, type LogItem } from '../../../shared/src/logStyles.ts';

const types: Record<number,string> = {
  [ChannelType.GuildText]:'Texto', [ChannelType.GuildVoice]:'Voz',
  [ChannelType.GuildCategory]:'Categoría', [ChannelType.GuildAnnouncement]:'Anuncios',
  [ChannelType.GuildForum]:'Foro', [ChannelType.GuildStageVoice]:'Escenario',
  [ChannelType.GuildMedia]:'Multimedia'
};

export function channelInfo(ch:GuildChannel) {
  const fields:Record<string,string> = {
    Nombre:ch.name, ID:ch.id, Tipo:types[ch.type] ?? ChannelType[ch.type],
    Categoría:ch.parent?.name || ch.parentId || 'Sin categoría', Posición:String(ch.rawPosition)
  };
  if ('topic' in ch && ch.topic) fields.Tema=String(ch.topic);
  if ('userLimit' in ch) fields['Límite de usuarios']=String(ch.userLimit || 'Sin límite');
  return fields;
}

export function channelChanges(a:GuildChannel,b:GuildChannel) {
  const result:LogItem[]=[];
  const fields:Record<string,string>={Canal:'<#'+b.id+'>',ID:b.id,Tipo:types[b.type]||ChannelType[b.type]};
  const before:string[]=[],after:string[]=[];
  const diff=(label:string,old:unknown,next:unknown)=>{
    if(old===next) return;
    before.push(label+' · '+(old ?? 'Sin valor'));
    after.push(label+' · '+(next ?? 'Sin valor'));
  };
  diff('Nombre',a.name,b.name);
  diff('Categoría',a.parent?.name ?? a.parentId,b.parent?.name ?? b.parentId);
  diff('Posición',a.rawPosition,b.rawPosition);
  if ('topic' in a && 'topic' in b) diff('Tema',a.topic,b.topic);
  if ('nsfw' in a && 'nsfw' in b) diff('Contenido restringido',a.nsfw?'Sí':'No',b.nsfw?'Sí':'No');
  if ('rateLimitPerUser' in a && 'rateLimitPerUser' in b) diff('Modo lento',a.rateLimitPerUser+' s',b.rateLimitPerUser+' s');
  if (a.isVoiceBased() && b.isVoiceBased()) {
    diff('Bitrate',a.bitrate/1000+' kbps',b.bitrate/1000+' kbps');
    diff('Cupo',a.userLimit || 'Sin límite',b.userLimit || 'Sin límite');
    diff('Región',a.rtcRegion ?? 'Automática',b.rtcRegion ?? 'Automática');
  }
  if(before.length) result.push({...item('channelEdit',{...fields,Antes:before.join('\n'),Después:after.join('\n')}),
    auditKey:b.id+':'+(a.name!==b.name?'name:'+b.name:'ChannelUpdate')});

  const old=a.permissionOverwrites.cache, next=b.permissionOverwrites.cache;
  for(const id of new Set([...old.keys(),...next.keys()])) {
    const left=old.get(id),right=next.get(id),target=right ?? left!;
    const change:Record<string,string>={...fields};
    if(target.type===OverwriteType.Role) change.Rol=id===b.guild.id?'@everyone':'<@&'+id+'>';
    else change.Usuario='<@'+id+'>';
    const allow=left?.allow.bitfield ?? 0n, deny=left?.deny.bitfield ?? 0n;
    const newAllow=right?.allow.bitfield ?? 0n, newDeny=right?.deny.bitfield ?? 0n;
    const states:[string,bigint][]=[
      ['Permitidos',newAllow & ~allow],['Denegados',newDeny & ~deny],
      ['Permisos retirados',allow & ~(newAllow|newDeny)],['Denegaciones retiradas',deny & ~(newAllow|newDeny)]
    ];
    for(const [label,bits] of states) if(bits) change[label]=new PermissionsBitField(bits).toArray().join(', ');
    if(left && right && !states.some(([,bits])=>bits)) continue;
    change.Ajuste=!left?'Excepción creada':!right?'Excepción eliminada':'Excepción modificada';
    result.push({...item('channelPermissions',change),auditKey:b.id+':overwrite:'+id});
  }
  return result;
}
