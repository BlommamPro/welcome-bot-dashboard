import { item, type LogItem } from '../../../shared/src/logStyles.ts';
import { Events, type Client, type Guild, type APIAttachment } from 'discord.js';
import { allowed, configs, type Settings } from '../../../shared/src/index.ts';

type Snapshot = { author:string, body:string, attachments:APIAttachment[], time:number };
type File = {name:string, attachment:Buffer};
type Packet = {guild_id:string,channel_id:string,id:string,ids?:string[],content?:string,
  author?:{id:string,bot?:boolean},webhook_id?:string,attachments?:APIAttachment[]};
const MiB = 1024*1024;
const recent = new Map<string,Snapshot>();
const copies = new Map<string,Buffer>();
let bytes = 0, downloading = 0, sending = 0;

function discard(id:string) {
  bytes -= copies.get(id)?.length ?? 0;
  copies.delete(id);
}
function forget(id:string) {
  for (const file of recent.get(id)?.attachments ?? []) discard(file.id);
  recent.delete(id);
}
setInterval(()=>{
  for (const [id,s] of recent) if (Date.now()-s.time>1800000) forget(id);
},60000).unref();

async function copy(id:string,file:APIAttachment) {
  if (file.size > MiB || downloading>=2 || copies.has(file.id) ||
    !/^https:\/\/cdn\.discordapp\.com\/attachments\//.test(file.url)) return;
  downloading++;
  try {
    const res = await fetch(file.url,{redirect:'error',signal:AbortSignal.timeout(5000)});
    if (!res.ok || Number(res.headers.get('content-length') ?? -1)!==file.size) {
      await res.body?.cancel();
      return;
    }
    const data = Buffer.from(await res.arrayBuffer());
    if (!recent.get(id)?.attachments.some(a=>a.id===file.id) || copies.has(file.id)) return;
    while (bytes+data.length>8*MiB) discard(copies.keys().next().value!);
    copies.set(file.id,data);
    bytes+=data.length;
  } catch { /* Conservamos los metadatos si el CDN no responde. */ }
  finally {downloading--;}
}

function describe(s?:Snapshot) {
  if (!s) return 'No disponible en la caché';
  return [s.body || '(sin texto)',...s.attachments.map(f=>f.filename+' · '+f.size+' bytes · '+f.url)].join('\n');
}

export function watchMessages(client:Client,
  summary:(guild:Guild,entry:LogItem)=>void,
  send:(guild:Guild,cfg:Settings,entry:LogItem,files:File[])=>Promise<void>) {
  client.on(Events.Raw,({t,d}:{t:string,d:Packet})=>{
    if (!['MESSAGE_CREATE','MESSAGE_UPDATE','MESSAGE_DELETE','MESSAGE_DELETE_BULK'].includes(t)
        || !allowed.has(d.guild_id) || d.webhook_id || d.author?.bot) return;
    const guild = client.guilds.cache.get(d.guild_id);
    const cfg = configs.get(d.guild_id);
    if (!guild || !cfg?.logsEnabled || !cfg.logGroups.split(',').includes('messages')) return;
    const Canal='<#'+d.channel_id+'>';
    const enabled = cfg.logContent && process.env.MESSAGE_CONTENT==='true';
    const deleted = t.startsWith('MESSAGE_DELETE');
    if (!deleted && (!enabled || (d.content===undefined && !d.attachments))) {
      if (t==='MESSAGE_UPDATE' && !enabled) summary(guild,item('edit',{Canal,Mensaje:d.id}));
      return;
    }
    if (d.ids) {
      const lines:string[]=[];
      const files:File[]=[];
      for (const id of d.ids) {
        const cached=recent.get(id);
        if (enabled && cached) {
          lines.push(id+' · Autor '+cached.author+'\n'+describe(cached));
          if (cfg.logFiles) for (const f of cached.attachments) {
            const data=copies.get(f.id);
            if (data && files.length<9) files.push({name:'SPOILER_'+f.filename,attachment:data});
          }
        }
        forget(id);
      }
      const bulk=item('bulk',{Canal,Eliminados:String(d.ids.length),Recuperados:String(lines.length)});
      if (!lines.length || sending>=3) summary(guild,bulk);
      else {
        files.unshift({name:'mensajes.txt',attachment:Buffer.from(lines.join('\n\n'))});
        sending++;
        void send(guild,cfg,bulk,files).finally(()=>{sending--;});
      }
      return;
    }
    for (const id of [d.id]) {
      const before = recent.get(id);
      const after:Snapshot = {
        author:d.author?.id ?? before?.author ?? 'desconocido',
        body:d.content ?? before?.body ?? '',
        attachments:d.attachments ?? before?.attachments ?? [],
        time:Date.now()
      };
      if (!deleted) {
        recent.delete(id);
        if (recent.size>=250) forget(recent.keys().next().value!);
        recent.set(id,after);
        if (cfg.logFiles) for (const f of after.attachments) void copy(id,f);
        if (t==='MESSAGE_CREATE' || (before && before.body===after.body &&
          before.attachments.map(a=>a.id).join()===after.attachments.map(a=>a.id).join())) continue;
      }
      const entry=item(deleted?'delete':'edit',{Canal,Mensaje:deleted?'`'+id+'`':'['+id+'](https://discord.com/channels/'+guild.id+'/'+d.channel_id+'/'+id+')',
        Autor:after.author==='desconocido'?'No disponible':'<@'+after.author+'> · '+after.author});
      if (/^\d{17,20}$/.test(id)) {
        const seconds = ((BigInt(id)>>22n)+1420070400000n)/1000n;
        entry.fields['Mensaje creado']='<t:'+seconds+':R>';
      }
      if (!enabled || (deleted && !before) || sending>=3) {
        entry.fields.Detalle = enabled && sending>=3 ? 'Límite de envíos' : 'Contenido no disponible';
        summary(guild,entry);
      } else {
        const details = (deleted?'Contenido eliminado':'Antes')+'\n'+describe(before)+
          (deleted?'':'\n\nDespués\n'+describe(after));
        const files:File[]=[];
        if (describe(before).length>1024 || (!deleted && describe(after).length>1024)) files.push({name:'registro-'+id+'.txt',attachment:Buffer.from(details)});
        if (cfg.logFiles) {
          const all = new Map([...(before?.attachments ?? []),...after.attachments].map(f=>[f.id,f]));
          for (const f of all.values()) {
            const data = copies.get(f.id);
            if (data && files.length<10) files.push({name:'SPOILER_'+f.filename,attachment:data});
          }
        }
        sending++;
        entry.fields[deleted?'Contenido eliminado':'Antes']=describe(before);
        if (!deleted) entry.fields.Después=describe(after);
        if (files[0]?.name.startsWith('registro-')) entry.fields.Detalle='Texto completo en el archivo TXT.';
        void send(guild,cfg,entry,files).finally(()=>{sending--;});
      }
      if (deleted) forget(id);
      else for (const f of before?.attachments ?? []) if (!after.attachments.some(a=>a.id===f.id)) discard(f.id);
    }
  });
}
