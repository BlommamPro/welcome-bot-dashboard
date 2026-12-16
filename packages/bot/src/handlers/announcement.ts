import { ContainerBuilder, MessageFlags, ButtonStyle, ButtonBuilder, ActionRowBuilder } from 'discord.js';
import {
  GuildMember, type PartialGuildMember,
  EmbedBuilder,
  AttachmentBuilder,
  TextChannel,
  Guild,
} from 'discord.js';
import { type Settings, renderCard } from '../../../shared/src/index.ts';

function renderTemplate(tpl: string, member: GuildMember | PartialGuildMember, kind: 'welcome' | 'goodbye', inviterId: string | null, fallback: string) {
  return tpl
    .replaceAll('{display}', () => member.displayName || member.user.globalName || member.user.username)
    .replaceAll('{id}', member.id)
    .replaceAll('{serverId}', member.guild.id)
    .replaceAll('{date}', new Date().toISOString().slice(0,10))
    .replaceAll('{user}', kind === 'welcome' ? `<@${member.id}>` : member.user.username)
    .replaceAll('{username}', member.user.username)
    .replaceAll('{server}', member.guild.name)
    .replaceAll('{count}', String(member.guild.memberCount))
    .replaceAll('{inviter}', inviterId ? `<@${inviterId}>` : fallback);
}

function getChannels(guild: Guild, idsRaw: string | null): TextChannel[] {
  if (!idsRaw) return [];
  const ids = idsRaw.split(',').map(s => s.trim()).filter(Boolean);
  const channels: TextChannel[] = [];
  for (const id of ids) {
    const ch = guild.channels.cache.get(id);
    if (ch?.isTextBased()) channels.push(ch as TextChannel);
  }
  return channels;
}

export async function sendAnnouncement(
  member: GuildMember | PartialGuildMember,
  cfg: Settings,
  kind: 'welcome' | 'goodbye',
  test: boolean,
  inviterId: string | null = null,
) {
  if (!cfg[`${kind}Enabled`] || !cfg[`${kind}Channel`]) {
    if (test) throw new Error('Activa el mensaje y selecciona un canal válido.');
    return;
  }

  const channels = getChannels(member.guild, cfg[`${kind}Channel`]);
  if (channels.length === 0) {
    if (test) throw new Error('Activa el mensaje y selecciona un canal válido.');
    return;
  }

  const tpl = (s: string | null | undefined) => renderTemplate(s ?? '', member, kind, inviterId, cfg.inviteFallback);

  const choices = [cfg[`${kind}Message`], ...cfg[`${kind}Variants`].split('\n')].filter(s=>s?.trim());
  const desc = tpl(choices[Math.floor(Math.random()*choices.length)]);
  const plain = cfg[`${kind}Plain`];
  if (plain && !desc.trim() && !cfg[`${kind}EmbedShowCard`]) {
    throw Error('Agrega texto o activa la tarjeta.');
  }
  try {
    const embed = new EmbedBuilder().setColor(cfg[`${kind}Color`] as `#${string}`);


    if (desc.trim()) embed.setDescription(desc);

    const title = tpl(cfg[`${kind}EmbedTitle`]);
    if (title.trim()) {
      if (cfg[`${kind}EmbedTitleUrl`]?.trim()) embed.setTitle(title).setURL(cfg[`${kind}EmbedTitleUrl`]);
      else embed.setTitle(title);
    }

    const authorName = tpl(cfg[`${kind}EmbedAuthorName`]);
    if (authorName.trim()) {
      const icon = cfg[`${kind}EmbedAuthorIcon`]?.trim() || undefined;
      embed.setAuthor({ name: authorName, iconURL: icon });
    }

    if (cfg[`${kind}EmbedThumbnail`]?.trim()) {
      const thumbUrl = cfg[`${kind}EmbedThumbnail`] === 'avatar'
        ? member.user.displayAvatarURL({ size: 256 })
        : cfg[`${kind}EmbedThumbnail`];
      embed.setThumbnail(thumbUrl);
    }

    const files: AttachmentBuilder[] = [];
    if (cfg[`${kind}EmbedShowCard`]) {
      const buffer = await renderCard({
        width: cfg[`${kind}CardWidth`],
        height: cfg[`${kind}CardHeight`],
        layout: (cfg[`${kind}CardLayout`] as any) ?? 'centered',

        bgColor: cfg[`${kind}CardBgColor`],
        bgType: (cfg[`${kind}CardBgType`] as any) ?? 'solid',
        bgColor2: cfg[`${kind}CardBgColor2`],
        bgAngle: cfg[`${kind}CardBgAngle`],
        blur: cfg[`${kind}CardBlur`],
        effect: cfg[kind === 'welcome' ? 'welcomeCardEffect' : 'goodbyeCardEffect'],
        bgImage: cfg[`${kind}Image`],
        overlayColor: cfg[`${kind}CardOverlayColor`],
        overlayOpacity: cfg[`${kind}CardOverlayOpacity`],

        borderEnabled: cfg[`${kind}CardBorderEnabled`],
        borderColor: cfg[`${kind}CardBorderColor`],
        borderWidth: cfg[`${kind}CardBorderWidth`],
        borderRadius: cfg[`${kind}CardBorderRadius`],

        avatarUrl: member.user.displayAvatarURL({ extension: 'png', size: 512 }),
        avatarSize: cfg[`${kind}CardAvatarSize`],
        avatarX: cfg[`${kind}CardAvatarX`],
        avatarY: cfg[`${kind}CardAvatarY`],
        avatarBorder: cfg[`${kind}CardAvatarBorder`],
        avatarBorderW: cfg[`${kind}CardAvatarBorderW`],
        avatarRound: cfg[`${kind}CardAvatarRound`],

        username: cfg[`${kind}CardUsername`] ? tpl(cfg[kind === 'welcome' ? 'welcomeCardName' : 'goodbyeCardName']) : null,
        usernameColor: cfg[`${kind}CardUsernameColor`],
        usernameSize: cfg[`${kind}CardUsernameSize`],
        usernameX: cfg[`${kind}CardUsernameX`],
        usernameY: cfg[`${kind}CardUsernameY`],
        usernameFont: cfg[`${kind}CardUsernameFont`],
        usernameShadow: cfg[`${kind}CardUsernameShadow`],

        title: tpl(cfg[`${kind}CardTitle`]),
        titleColor: cfg[`${kind}CardTitleColor`],
        titleSize: cfg[`${kind}CardTitleSize`],
        titleX: cfg[`${kind}CardTitleX`],
        titleY: cfg[`${kind}CardTitleY`],
        titleFont: cfg[`${kind}CardTitleFont`],
        titleShadow: cfg[`${kind}CardTitleShadow`],
        titleShadowColor: cfg[`${kind}CardTitleShadowColor`],
        titleShadowBlur: cfg[`${kind}CardTitleShadowBlur`],

        subtitle: tpl(cfg[`${kind}CardSubtitle`]),
        subtitleColor: cfg[`${kind}CardSubtitleColor`],
        subtitleSize: cfg[`${kind}CardSubtitleSize`],
        subtitleX: cfg[`${kind}CardSubtitleX`],
        subtitleY: cfg[`${kind}CardSubtitleY`],
        subtitleFont: cfg[`${kind}CardSubtitleFont`],
        subtitleShadow: cfg[`${kind}CardSubtitleShadow`],
        subtitleShadowColor: cfg[`${kind}CardSubtitleShadowColor`],
        subtitleShadowBlur: cfg[`${kind}CardSubtitleShadowBlur`],

        watermarkEnabled: cfg[`${kind}CardWatermarkEnabled`],
        watermarkUrl: member.guild.iconURL({ extension: 'png', size: 256 }),
        watermarkSize: cfg[`${kind}CardWatermarkSize`],
        watermarkPos: (cfg[`${kind}CardWatermarkPos`] as any) ?? 'bottom-right',
        watermarkOpacity: cfg[`${kind}CardWatermarkOpacity`],
      });
      files.push(new AttachmentBuilder(buffer, { name: `${kind}.png` }));
      embed.setImage(`attachment://${kind}.png`);
    }

    const footer = tpl(cfg[`${kind}EmbedFooter`]);
    if (footer.trim()) {
      const icon = cfg[`${kind}EmbedFooterIcon`]?.trim() || undefined;
      embed.setFooter({ text: footer, iconURL: icon });
    }

    if (cfg[`${kind}EmbedTimestamp`]) embed.setTimestamp(new Date());

    const box = new ContainerBuilder();
    const v2 = !plain && cfg[`${kind}V2`];
    if (v2) {
      box.setAccentColor(embed.data.color ?? 0x9767ff);
      const gallery = cfg[`${kind}Gallery`].split('\n').filter(Boolean);
      if (files.length) gallery.unshift('attachment://'+kind+'.png');
      const media = () => {
        if (gallery.length) box.addMediaGalleryComponents(g=>g.addItems(...gallery.map(url=>({media:{url}}))));
      };
      if (cfg[`${kind}First`]) media();
      const heading = embed.data.url ? '['+title+']('+embed.data.url+')' : title;
      const body = [authorName && '**'+authorName+'**', heading && '## '+heading, desc].filter(Boolean).join('\n');
      if (body) {
        const text = body.slice(0,3400);
        if (embed.data.thumbnail) box.addSectionComponents(section=>section
          .addTextDisplayComponents(t=>t.setContent(text))
          .setThumbnailAccessory(t=>t.setURL(embed.data.thumbnail!.url)));
        else box.addTextDisplayComponents(t=>t.setContent(text));
      }
      if (cfg[`${kind}Divider`] && body) box.addSeparatorComponents(s=>s.setDivider(true));
      if (!cfg[`${kind}First`]) media();
      const links = cfg[`${kind}Links`].split('\n').filter(Boolean);
      if (links.length) box.addActionRowComponents(new ActionRowBuilder<ButtonBuilder>().addComponents(
        links.map(line=>new ButtonBuilder().setStyle(ButtonStyle.Link)
          .setLabel(line.slice(0,line.indexOf('|')).trim()).setURL(line.slice(line.indexOf('|')+1).trim()))));
      const note = [footer, embed.data.timestamp && '<t:'+Math.floor(Date.now()/1000)+':f>'].filter(Boolean).join(' · ');
      if (note) box.addTextDisplayComponents(t=>t.setContent('-# '+note.slice(0,500)));
      if (!body && !gallery.length && !links.length && !note) throw Error('Añade contenido al mensaje V2.');
    }
    await Promise.all(
      channels.map(ch =>
        ch.send(plain ? {content:desc.slice(0,2000) || undefined, files, allowedMentions:{parse:[]}} : v2 ? { flags:MessageFlags.IsComponentsV2, components:[box], files, allowedMentions:{parse:[]} } : { embeds: [embed], files }).catch(err => {
          if (test) throw err;
          console.error(`Error enviando ${kind} a ${ch.id}:`, err);
        })
      )
    );
  } catch (error) {
    if (test) throw error;
    console.error('Error generando ' + kind, error);
    if (plain) {
      if (desc.trim()) await Promise.allSettled(channels.map(ch=>ch.send({content:desc.slice(0,2000),allowedMentions:{parse:[]}})));
      return;
    }
    const embed = new EmbedBuilder().setColor(cfg[`${kind}Color`] as `#${string}`);

    if (desc.trim()) embed.setDescription(desc);
    await Promise.all(channels.map(ch => ch.send({ embeds: [embed] }).catch(() => {})));
  }
}