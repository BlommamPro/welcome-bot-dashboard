import { styles, item } from '../../../shared/src/logStyles.ts';
import { provision, logEvent } from '../../../bot/src/handlers/logs.ts';
import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { configs, renderCard, UPLOADS_DIR } from '../../../shared/src/index.ts';

import type { Client, Role } from 'discord.js';
import { allowed } from '../../../shared/src/index.ts';
import { handleMemberAdd } from '../../../bot/src/handlers/welcome.ts';
import { handleMemberRemove } from '../../../bot/src/handlers/goodbye.ts';
import { setupVerificationMessage } from '../../../bot/src/handlers/verification.ts';
import { cacheGuildInvites } from '../../../bot/src/handlers/invites.ts';
import { readFile, unlink } from 'node:fs/promises';

const storage = multer.diskStorage({
  destination: UPLOADS_DIR,
  filename: (_req, file, cb) => {
    const ext = '.' + file.mimetype.split('/')[1];
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!/^image\/(png|jpe?g|gif|webp)$/.test(file.mimetype)) {
      return cb(new Error('Solo imágenes PNG/JPG/GIF/WEBP'));
    }
    cb(null, true);
  },
});

const num = (v: any, def: number, min = -10000, max = 10000) => {
  if (v === undefined || v === null || v === '') return def;
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(min, Math.min(max, Math.trunc(n)));
};

const numF = (v: any, def: number, min = 0, max = 1) => {
  if (v === undefined || v === null || v === '') return def;
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(min, Math.min(max, n));
};

const bool = (v: any) => v === 'on' || v === true || v === 'true';
const str = (v: any, def: string) => (v === undefined || v === null || v === '' ? def : String(v));
const nullableStr = (v: any) => (v === undefined || v === null || v === '' ? null : String(v));

const CARD_W = (v: any, def: number) => num(v, def, 200, 2000);
const CARD_H = (v: any, def: number) => num(v, def, 100, 2000);
const FONT_SIZE = (v: any, def: number) => num(v, def, 8, 200);
const BORDER_W = (v: any, def: number) => num(v, def, 0, 20);
const RADIUS = (v: any, def: number) => num(v, def, 0, 200);
const BLUR = (v: any, def: number) => num(v, def, 0, 50);
const ANGLE = (v: any, def: number) => num(v, def, 0, 360);
const POS_OFFSET = (v: any, def: number) => num(v, def, -2000, 2000);

export function guildRouter(client: Client) {
  const router = Router();
  const botGuilds = client.guilds.cache;
  const canManage = (g: any) => allowed.has(g.id) &&
    (g.owner || (BigInt(g.permissions ?? 0) & 0x28n) !== 0n);

  let previews = 0;
  router.post('/:id/preview/:type', (req, res, next) => {
    if (previews >= 2) return res.status(429).json({ error: 'Espera un momento y vuelve a probar.' });
    previews++;
    res.once('close', () => { previews--; });
    next();
  });

  router.use('/:id', async (req: any, res, next) => {
    const id = req.params.id;
    if (!req.user.guilds.some((g: any) => g.id === id && canManage(g))) {
      return res.status(403).json({ error: 'Sin acceso' });
    }
    const guild = botGuilds.get(id);
    if (!guild && req.method !== 'GET') return res.status(404).json({ error: 'Bot ausente' });
    if (guild) {
      const member = await guild.members.fetch(req.user.id).catch(() => null);
      if (!member?.permissions.has('ManageGuild')) return res.status(403).json({ error: 'Sin acceso' });
      res.locals.actor = member;
      res.locals.canAssign = (role?: Role) => !!role && role.editable && role.id !== guild.id &&
        member.permissions.has('ManageRoles') &&
        (guild.ownerId === member.id || member.roles.highest.comparePositionTo(role) > 0);
    }
    next();
  });

  router.get('/', async (req: any, res) => {
    const adminGuilds = req.user.guilds.filter(canManage);

    const guildsWithBot = adminGuilds.map((g: any) => ({
      ...g,
      hasBot: botGuilds.has(g.id),
    }));

    const map = Object.fromEntries(adminGuilds.map((g: any) => [g.id, configs.get(g.id)]));
    res.render('guilds', {
      guilds: guildsWithBot,
      configs: map,
      user: req.user,
      clientId: process.env.CLIENT_ID,
    });
  });

  router.get('/:id', async (req: any, res) => {
    const guild = req.user.guilds.find((g: any) => g.id === req.params.id);
    if (!guild) return res.status(403).send('Sin acceso');

    const hasBot = botGuilds.has(guild.id);

    if (!hasBot) {
      return res.render('invite', {
        guild,
        clientId: process.env.CLIENT_ID,
        user: req.user,
      });
    }

    const config = configs.get(guild.id) ?? configs.save(guild.id, {
      welcomeCardEffect: 'orbit', welcomeCardBgType: 'linear', welcomeCardBgColor: '#130f3b',
      welcomeCardBgColor2: '#7231e8', welcomeCardTitleColor: '#ffffff', welcomeCardAvatarBorder: '#ffffff',
      goodbyeCardEffect: 'wave', goodbyeCardBgType: 'linear', goodbyeCardBgColor: '#451345',
      goodbyeCardBgColor2: '#e14879', goodbyeCardTitleColor: '#ffffff', goodbyeCardAvatarBorder: '#ffffff',
      welcomeCardBorderRadius: 24, goodbyeCardBorderRadius: 24,
      welcomeCardAvatarY: 45, goodbyeCardAvatarY: 45,
      welcomeCardTitleY: 255, goodbyeCardTitleY: 255,
      welcomeCardSubtitleY: 375, goodbyeCardSubtitleY: 375,
    });
    const server = botGuilds.get(guild.id)!;
    const avatar = req.user.avatar
      ? `https://cdn.discordapp.com/avatars/${req.user.id}/${req.user.avatar}.png?size=512`
      : 'https://cdn.discordapp.com/embed/avatars/0.png';
    res.render('guild', { guild, config, styles, avatar, sampleId:req.user.id, members: server.memberCount ?? 0 });
  });

  router.get('/:id/resources', async (req: any, res) => {
    const guild = req.user.guilds.find((g: any) => g.id === req.params.id);
    if (!guild) return res.status(403).json({ error: 'Sin acceso' });

    try {
      const server = botGuilds.get(guild.id);
      if (!server) return res.status(404).json({ error: 'Bot ausente' });
      const channels = server.channels.cache.filter(c => c.type === 0 || c.type === 5)
        .map(c => ({ id: c.id, name: c.name, type: c.type })).sort((a,b) => a.name.localeCompare(b.name));
      const roles = server.roles.cache.filter(r => res.locals.canAssign(r))
        .map(r => ({ id: r.id, name: r.name, color: r.hexColor, position: r.position }))
        .sort((a,b) => b.position - a.position);
      res.json({ channels, roles });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/:id', upload.fields([
    { name: 'logAvatar', maxCount: 1 },
    { name: 'welcomeImage', maxCount: 1 },
    { name: 'goodbyeImage', maxCount: 1 },
  ]), async (req: any, res) => {
    const guild = req.user.guilds.find((g: any) => g.id === req.params.id);
    if (!guild) return res.status(403).send('Sin acceso');

    const b = req.body;
    const files: any = req.files ?? {};

    const color = (v: string) => /^#[a-f0-9]{6}$/i.test(v) ? v : '#9664ff';
    const data: any = {
      welcomeCardEffect: str(b.welcomeCardEffect, 'none'),
      goodbyeCardEffect: str(b.goodbyeCardEffect, 'none'),
      welcomeDmTitle: str(b.welcomeDmTitle, '').slice(0, 256),
      welcomeDmColor: color(b.welcomeDmColor),
      rolesAfterVerification: bool(b.rolesAfterVerification),
      verificationTitle: str(b.verificationTitle, 'Verificación').slice(0, 256),
      verificationColor: color(b.verificationColor),
      verificationSuccess: str(b.verificationSuccess, '¡Verificado!').slice(0, 500),
      inviteFallback: str(b.inviteFallback, 'alguien').slice(0, 80),
      welcomeEnabled: bool(b.welcomeEnabled),
      welcomeChannel: nullableStr(b.welcomeChannel),
      welcomeMessage: nullableStr(b.welcomeMessage),
      welcomeEmbed: bool(b.welcomeEmbed),
      welcomeColor: str(b.welcomeColor, '#5865F2'),

      welcomeCardLayout: str(b.welcomeCardLayout, 'centered'),

      welcomeCardWidth: CARD_W(b.welcomeCardWidth, 1024),
      welcomeCardHeight: CARD_H(b.welcomeCardHeight, 450),
      welcomeCardBgColor: str(b.welcomeCardBgColor, '#1a1a2e'),
      welcomeCardBgType: str(b.welcomeCardBgType, 'solid'),
      welcomeCardBgColor2: str(b.welcomeCardBgColor2, '#5865F2'),
      welcomeCardBgAngle: ANGLE(b.welcomeCardBgAngle, 135),
      welcomeCardBlur: BLUR(b.welcomeCardBlur, 0),
      welcomeCardOverlayColor: str(b.welcomeCardOverlayColor, '#000000'),
      welcomeCardOverlayOpacity: numF(b.welcomeCardOverlayOpacity, 0),

      welcomeCardBorderEnabled: bool(b.welcomeCardBorderEnabled),
      welcomeCardBorderColor: str(b.welcomeCardBorderColor, '#5865F2'),
      welcomeCardBorderWidth: BORDER_W(b.welcomeCardBorderWidth, 4),
      welcomeCardBorderRadius: RADIUS(b.welcomeCardBorderRadius, 0),

      welcomeCardTitle: str(b.welcomeCardTitle, '¡Bienvenido!'),
      welcomeCardTitleColor: str(b.welcomeCardTitleColor, '#ff4757'),
      welcomeCardTitleSize: FONT_SIZE(b.welcomeCardTitleSize, 56),
      welcomeCardTitleX: POS_OFFSET(b.welcomeCardTitleX, 0),
      welcomeCardTitleY: POS_OFFSET(b.welcomeCardTitleY, 275),
      welcomeCardTitleFont: str(b.welcomeCardTitleFont, 'Inter'),
      welcomeCardTitleShadow: bool(b.welcomeCardTitleShadow),
      welcomeCardTitleShadowColor: str(b.welcomeCardTitleShadowColor, '#000000'),
      welcomeCardTitleShadowBlur: BLUR(b.welcomeCardTitleShadowBlur, 8),

      welcomeCardSubtitle: b.welcomeCardSubtitle ?? '',
      welcomeCardSubtitleColor: str(b.welcomeCardSubtitleColor, '#ffffff'),
      welcomeCardSubtitleSize: FONT_SIZE(b.welcomeCardSubtitleSize, 32),
      welcomeCardSubtitleX: POS_OFFSET(b.welcomeCardSubtitleX, 0),
      welcomeCardSubtitleY: POS_OFFSET(b.welcomeCardSubtitleY, 355),
      welcomeCardSubtitleFont: str(b.welcomeCardSubtitleFont, 'Inter'),
      welcomeCardSubtitleShadow: bool(b.welcomeCardSubtitleShadow),
      welcomeCardSubtitleShadowColor: str(b.welcomeCardSubtitleShadowColor, '#000000'),
      welcomeCardSubtitleShadowBlur: BLUR(b.welcomeCardSubtitleShadowBlur, 6),

      welcomeCardUsername: bool(b.welcomeCardUsername),
      welcomeCardUsernameColor: str(b.welcomeCardUsernameColor, '#ffffff'),
      welcomeCardUsernameSize: FONT_SIZE(b.welcomeCardUsernameSize, 40),
      welcomeCardUsernameX: POS_OFFSET(b.welcomeCardUsernameX, 0),
      welcomeCardUsernameY: POS_OFFSET(b.welcomeCardUsernameY, 320),
      welcomeCardUsernameFont: str(b.welcomeCardUsernameFont, 'Inter'),
      welcomeCardUsernameShadow: bool(b.welcomeCardUsernameShadow),

      welcomeCardAvatarSize: num(b.welcomeCardAvatarSize, 160, 16, 500),
      welcomeCardAvatarX: POS_OFFSET(b.welcomeCardAvatarX, 0),
      welcomeCardAvatarY: POS_OFFSET(b.welcomeCardAvatarY, 80),
      welcomeCardAvatarBorder: str(b.welcomeCardAvatarBorder, '#5865F2'),
      welcomeCardAvatarBorderW: BORDER_W(b.welcomeCardAvatarBorderW, 6),
      welcomeCardAvatarRound: bool(b.welcomeCardAvatarRound),

      welcomeCardWatermarkEnabled: bool(b.welcomeCardWatermarkEnabled),
      welcomeCardWatermarkSize: num(b.welcomeCardWatermarkSize, 48, 8, 300),
      welcomeCardWatermarkPos: str(b.welcomeCardWatermarkPos, 'bottom-right'),
      welcomeCardWatermarkOpacity: numF(b.welcomeCardWatermarkOpacity, 0.5),

      welcomeEmbedTitle: nullableStr(b.welcomeEmbedTitle),
      welcomeEmbedTitleUrl: nullableStr(b.welcomeEmbedTitleUrl),
      welcomeEmbedAuthorName: nullableStr(b.welcomeEmbedAuthorName),
      welcomeEmbedAuthorIcon: nullableStr(b.welcomeEmbedAuthorIcon),
      welcomeEmbedThumbnail: nullableStr(b.welcomeEmbedThumbnail),
      welcomeEmbedFooter: b.welcomeEmbedFooter ?? '',
      welcomeEmbedFooterIcon: nullableStr(b.welcomeEmbedFooterIcon),
      welcomeEmbedTimestamp: bool(b.welcomeEmbedTimestamp),
      welcomeEmbedShowCard: bool(b.welcomeEmbedShowCard),

      welcomeAutoRoleEnabled: bool(b.welcomeAutoRoleEnabled),
      welcomeAutoRoleIds: b.welcomeAutoRoleIds || '',
      welcomeDmEnabled: bool(b.welcomeDmEnabled),
      welcomeDmMessage: b.welcomeDmMessage || '',
      verificationEnabled: bool(b.verificationEnabled),
      verificationChannel: nullableStr(b.verificationChannel),
      verificationRoleId: nullableStr(b.verificationRoleId),
      verificationMessage: b.verificationMessage || '',
      verificationButtonText: b.verificationButtonText || '✅ Verificarme',
      welcomeTrackInvites: bool(b.welcomeTrackInvites),

      goodbyeEnabled: bool(b.goodbyeEnabled),
      goodbyeChannel: nullableStr(b.goodbyeChannel),
      goodbyeMessage: nullableStr(b.goodbyeMessage),
      goodbyeEmbed: bool(b.goodbyeEmbed),
      goodbyeColor: str(b.goodbyeColor, '#ED4245'),

      goodbyeCardLayout: str(b.goodbyeCardLayout, 'centered'),

      goodbyeCardWidth: CARD_W(b.goodbyeCardWidth, 1024),
      goodbyeCardHeight: CARD_H(b.goodbyeCardHeight, 450),
      goodbyeCardBgColor: str(b.goodbyeCardBgColor, '#1a1a2e'),
      goodbyeCardBgType: str(b.goodbyeCardBgType, 'solid'),
      goodbyeCardBgColor2: str(b.goodbyeCardBgColor2, '#ED4245'),
      goodbyeCardBgAngle: ANGLE(b.goodbyeCardBgAngle, 135),
      goodbyeCardBlur: BLUR(b.goodbyeCardBlur, 0),
      goodbyeCardOverlayColor: str(b.goodbyeCardOverlayColor, '#000000'),
      goodbyeCardOverlayOpacity: numF(b.goodbyeCardOverlayOpacity, 0),

      goodbyeCardBorderEnabled: bool(b.goodbyeCardBorderEnabled),
      goodbyeCardBorderColor: str(b.goodbyeCardBorderColor, '#ED4245'),
      goodbyeCardBorderWidth: BORDER_W(b.goodbyeCardBorderWidth, 4),
      goodbyeCardBorderRadius: RADIUS(b.goodbyeCardBorderRadius, 0),

      goodbyeCardTitle: str(b.goodbyeCardTitle, '¡Adiós!'),
      goodbyeCardTitleColor: str(b.goodbyeCardTitleColor, '#ED4245'),
      goodbyeCardTitleSize: FONT_SIZE(b.goodbyeCardTitleSize, 56),
      goodbyeCardTitleX: POS_OFFSET(b.goodbyeCardTitleX, 0),
      goodbyeCardTitleY: POS_OFFSET(b.goodbyeCardTitleY, 275),
      goodbyeCardTitleFont: str(b.goodbyeCardTitleFont, 'Inter'),
      goodbyeCardTitleShadow: bool(b.goodbyeCardTitleShadow),
      goodbyeCardTitleShadowColor: str(b.goodbyeCardTitleShadowColor, '#000000'),
      goodbyeCardTitleShadowBlur: BLUR(b.goodbyeCardTitleShadowBlur, 8),

      goodbyeCardSubtitle: b.goodbyeCardSubtitle ?? '',
      goodbyeCardSubtitleColor: str(b.goodbyeCardSubtitleColor, '#ffffff'),
      goodbyeCardSubtitleSize: FONT_SIZE(b.goodbyeCardSubtitleSize, 32),
      goodbyeCardSubtitleX: POS_OFFSET(b.goodbyeCardSubtitleX, 0),
      goodbyeCardSubtitleY: POS_OFFSET(b.goodbyeCardSubtitleY, 355),
      goodbyeCardSubtitleFont: str(b.goodbyeCardSubtitleFont, 'Inter'),
      goodbyeCardSubtitleShadow: bool(b.goodbyeCardSubtitleShadow),
      goodbyeCardSubtitleShadowColor: str(b.goodbyeCardSubtitleShadowColor, '#000000'),
      goodbyeCardSubtitleShadowBlur: BLUR(b.goodbyeCardSubtitleShadowBlur, 6),

      goodbyeCardUsername: bool(b.goodbyeCardUsername),
      goodbyeCardUsernameColor: str(b.goodbyeCardUsernameColor, '#ffffff'),
      goodbyeCardUsernameSize: FONT_SIZE(b.goodbyeCardUsernameSize, 40),
      goodbyeCardUsernameX: POS_OFFSET(b.goodbyeCardUsernameX, 0),
      goodbyeCardUsernameY: POS_OFFSET(b.goodbyeCardUsernameY, 320),
      goodbyeCardUsernameFont: str(b.goodbyeCardUsernameFont, 'Inter'),
      goodbyeCardUsernameShadow: bool(b.goodbyeCardUsernameShadow),

      goodbyeCardAvatarSize: num(b.goodbyeCardAvatarSize, 160, 16, 500),
      goodbyeCardAvatarX: POS_OFFSET(b.goodbyeCardAvatarX, 0),
      goodbyeCardAvatarY: POS_OFFSET(b.goodbyeCardAvatarY, 80),
      goodbyeCardAvatarBorder: str(b.goodbyeCardAvatarBorder, '#ED4245'),
      goodbyeCardAvatarBorderW: BORDER_W(b.goodbyeCardAvatarBorderW, 6),
      goodbyeCardAvatarRound: bool(b.goodbyeCardAvatarRound),

      goodbyeCardWatermarkEnabled: bool(b.goodbyeCardWatermarkEnabled),
      goodbyeCardWatermarkSize: num(b.goodbyeCardWatermarkSize, 48, 8, 300),
      goodbyeCardWatermarkPos: str(b.goodbyeCardWatermarkPos, 'bottom-right'),
      goodbyeCardWatermarkOpacity: numF(b.goodbyeCardWatermarkOpacity, 0.5),

      goodbyeEmbedTitle: nullableStr(b.goodbyeEmbedTitle),
      goodbyeEmbedTitleUrl: nullableStr(b.goodbyeEmbedTitleUrl),
      goodbyeEmbedAuthorName: nullableStr(b.goodbyeEmbedAuthorName),
      goodbyeEmbedAuthorIcon: nullableStr(b.goodbyeEmbedAuthorIcon),
      goodbyeEmbedThumbnail: nullableStr(b.goodbyeEmbedThumbnail),
      goodbyeEmbedFooter: b.goodbyeEmbedFooter ?? '',
      goodbyeEmbedFooterIcon: nullableStr(b.goodbyeEmbedFooterIcon),
      goodbyeEmbedTimestamp: bool(b.goodbyeEmbedTimestamp),
      goodbyeEmbedShowCard: bool(b.goodbyeEmbedShowCard),
    };

    if (files.welcomeImage?.[0]) data.welcomeImage = files.welcomeImage[0].filename;
    if (files.goodbyeImage?.[0]) data.goodbyeImage = files.goodbyeImage[0].filename;
    if (!files.welcomeImage && b.removeWelcomeImage === 'on') data.welcomeImage = null;
    if (!files.goodbyeImage && b.removeGoodbyeImage === 'on') data.goodbyeImage = null;

    const previous = configs.get(guild.id);
    if (b.verificationRoleId === undefined) data.verificationRoleId = previous?.verificationRoleId ?? null;
    const server = botGuilds.get(guild.id)!;
    const roleIds = [...String(data.welcomeAutoRoleIds).split(','), data.verificationRoleId].filter(Boolean);
    const invalid = roleIds.some(id => !res.locals.canAssign(server.roles.cache.get(String(id).trim())));
    const needsVerification = data.rolesAfterVerification && data.welcomeAutoRoleEnabled &&
      (!data.verificationEnabled || !data.verificationRoleId || !data.verificationChannel);
    if (invalid || needsVerification) {
      for (const file of Object.values(files).flat() as Express.Multer.File[]) {
        await unlink(file.path).catch(() => {});
      }
      return res.status(400).json({ error: invalid ? 'Revisa la jerarquía y los permisos de los roles.' :
        'Activa la verificación y selecciona su canal y rol antes de aplazar los autorroles.' });
    }
    try {
      for (const kind of ['welcome','goodbye']) {
        data[kind+'Variants'] = String(b[kind+'Variants'] ?? '').split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0,10).map(x=>x.slice(0,2000)).join('\n');
        data[kind+'CardName'] = str(b[kind+'CardName'],'{username}').slice(0,100);
        for (const key of ['Plain','V2','Divider','First']) data[kind+key] = bool(b[kind+key]);
        for (const key of ['Links','Gallery']) {
          const lines = String(b[kind+key] || '').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
          if (lines.length > 5) throw Error('Máximo cinco líneas por lista.');
          for (const line of lines) {
            const link = key === 'Links';
            const pos = line.indexOf('|');
            if (link && (pos < 1 || pos > 80 || !line.slice(0,pos).trim())) throw Error('Usa Texto | https://ejemplo.com');
            const url = link ? line.slice(pos+1).trim() : line;
            if (!/^https:\/\//i.test(url) || url.length > 512 || !URL.canParse(url)) throw Error('Usa enlaces HTTPS válidos.');
          }
          data[kind+key] = lines.join('\n');
        }
      }
      if (files.logAvatar && b.logChannel === undefined) throw Error('Espera a que carguen los canales.');
      if (b.logChannel !== undefined) {
        const actor = res.locals.actor;
        data.logsEnabled = bool(b.logsEnabled);
        data.logChannel = String(b.logChannel);

        data.logName = str(b.logName,'WelcomeBots').trim().slice(0,80) || 'WelcomeBots';
        const photo = files.logAvatar?.[0];
        if (photo && (photo.size > 1024*1024 || !['image/png','image/jpeg','image/webp'].includes(photo.mimetype)))
          throw Error('Elige una foto PNG, JPG o WebP de hasta 1 MiB.');
        data.logAvatar = photo?.filename ?? (bool(b.removeLogAvatar) ? '' : previous?.logAvatar || '');
        const changedProfile = data.logName !== previous?.logName || data.logAvatar !== previous?.logAvatar;
        data.logGroups = ['members','roles','moderation','messages','voice','channels','server','panel','audit']
          .filter(key=>bool(b['log_'+key])).join(',');
        if (data.logsEnabled && !data.logGroups) throw Error('Selecciona al menos una categoría de registros.');
        data.logContent = bool(b.logContent);
        data.logFiles = bool(b.logFiles);
        data.logStyles = {...previous?.logStyles};
        for (const [key,[,icon,title,defaultColor]] of Object.entries(styles)) {
          if (b['color_'+key] === undefined) continue;
          data.logStyles[key] = {
            title:String(b['title_'+key] || '').trim().slice(0,70) || title,
            icon:String(b['icon_'+key] || '').trim().slice(0,16) || icon,
            color:/^#[a-f0-9]{6}$/i.test(b['color_'+key]) ? b['color_'+key] : defaultColor
          };
        }
        data.logRoutes = {};
        const groups = ['members','roles','moderation','messages','voice','channels','server','panel','audit'];
        const enabled = data.logsEnabled ? data.logGroups.split(',') : [];
        const repair = bool(b.repairHook) || changedProfile;
        const profile = {name:data.logName, avatar:data.logAvatar && data.logsEnabled
          ? await readFile(path.join(UPLOADS_DIR,path.basename(data.logAvatar))) : null};
        for (const key of groups) {
          const channel = String(b['route_'+key] ?? previous?.logRoutes[key]?.channel ?? '');
          if (!channel) continue;
          const old = previous?.logRoutes[key];
          data.logRoutes[key] = {channel, hook:old?.channel === channel ? old.hook : ''};
        }
        if (enabled.some((key:string)=>!data.logRoutes[key]) && !data.logChannel)
          throw Error('Elige un canal general o asigna un canal a cada categoría activa.');
        if (enabled.length && data.logContent && process.env.MESSAGE_CONTENT !== 'true')
          throw Error('Activa Message Content Intent en Discord y MESSAGE_CONTENT=true en el entorno. Reinicia el bot.');
        if (enabled.length && data.logChannel && (repair || !previous?.logHook || previous.logChannel !== data.logChannel || !previous.logsEnabled))
          data.logHook = await provision(server,actor,data.logChannel,'',profile);
        else if (previous?.logChannel !== data.logChannel) data.logHook = '';
        for (const key of enabled) {
          const dest = data.logRoutes[key];
          if (dest && (repair || !dest.hook || !previous?.logsEnabled || !previous.logGroups.split(',').includes(key)))
            dest.hook = await provision(server,actor,dest.channel,key,profile);
        }
      }
    } catch (error) {
      for (const file of Object.values(files).flat() as Express.Multer.File[]) await unlink(file.path).catch(()=>{});
      return res.status(400).json({error:(error as Error).message});
    }
    configs.save(guild.id, data);
    const switches = {welcomeEnabled:'Bienvenida',goodbyeEnabled:'Despedida',logsEnabled:'Registros',welcomeDmEnabled:'DM',verificationEnabled:'Verificación',welcomeAutoRoleEnabled:'Autorroles',welcomeTrackInvites:'Invitaciones'};
    const changed = Object.entries(switches).filter(([key])=>key in data && previous?.[key as keyof typeof previous]!==data[key]);
    logEvent(server,item('panel',{Responsable:'<@'+req.user.id+'>',...(changed.length ? {
      Antes:changed.map(([k,v])=>v+' · '+(data[k]?'Desactivado':'Activado')).join('\n'),
      Después:changed.map(([k,v])=>v+' · '+(data[k]?'Activado':'Desactivado')).join('\n')
    } : {Acción:'Ajustes guardados'})}));
    if (previous?.welcomeTrackInvites !== data.welcomeTrackInvites) {
      void cacheGuildInvites(botGuilds.get(guild.id)!);
    }
    for (const key of ['welcomeImage', 'goodbyeImage', 'logAvatar'] as const) {
      const old = previous?.[key];
      if (old && key in data && old !== data[key] && /^[a-f0-9-]{36}\.\w+$/i.test(old)) {
        await unlink(path.join(UPLOADS_DIR, old)).catch(() => {});
      }
    }

    res.redirect(`/guilds/${guild.id}?saved=1`);
  });

  router.post('/:id/preview/:type', upload.fields([
    { name: 'welcomeImage', maxCount: 1 },
    { name: 'goodbyeImage', maxCount: 1 },
    { name: 'bgImage', maxCount: 1 },
  ]), async (req: any, res) => {
    const { id, type } = req.params;
    const guild = req.user.guilds.find((g: any) => g.id === id);
    if (!guild) return res.status(403).json({ error: 'Sin acceso' });

    const b = req.body;

    const isWelcome = type === 'welcome';
    const prefix = isWelcome ? 'welcome' : 'goodbye';

    const existing = configs.get(id);
    const files: any = req.files ?? {};
    const uploadedFile =
      files[prefix + 'Image']?.[0] ?? files.bgImage?.[0] ?? null;

    const remove = bool(isWelcome ? b.removeWelcomeImage : b.removeGoodbyeImage);
    const bgImage: string | null =
      uploadedFile?.filename ??
      (remove ? null : isWelcome ? existing?.welcomeImage : existing?.goodbyeImage) ??
      null;

    const fakeUsername = b.previewUsername || 'Usuario';
    const fakeCount = num(b.previewCount, 18);
    const replace = (s: string) =>
      s
        .replaceAll('{display}', fakeUsername)
        .replaceAll('{id}', String(req.user.id))
        .replaceAll('{serverId}', guild.id)
        .replaceAll('{date}', new Date().toISOString().slice(0,10))
        .replaceAll('{user}', fakeUsername)
        .replaceAll('{username}', fakeUsername)
        .replaceAll('{server}', guild.name)
        .replaceAll('{count}', String(fakeCount))
        .replaceAll('{inviter}', b.welcomeTrackInvites ? 'Invitador' : b.inviteFallback || 'alguien');

    try {
      const buffer = await renderCard({
        width: CARD_W(b[`${prefix}CardWidth`], 1024),
        height: CARD_H(b[`${prefix}CardHeight`], 450),
        layout: str(b[`${prefix}CardLayout`], 'centered') as any,

        bgColor: str(b[`${prefix}CardBgColor`], '#1a1a2e'),
        bgType: str(b[`${prefix}CardBgType`], 'solid') as any,
        bgColor2: str(b[`${prefix}CardBgColor2`], '#5865F2'),
        bgAngle: ANGLE(b[`${prefix}CardBgAngle`], 135),
        blur: BLUR(b[`${prefix}CardBlur`], 0),
        bgImage,
        effect: b[prefix + 'CardEffect'],
        overlayColor: str(b[`${prefix}CardOverlayColor`], '#000000'),
        overlayOpacity: numF(b[`${prefix}CardOverlayOpacity`], 0),

        borderEnabled: bool(b[`${prefix}CardBorderEnabled`]),
        borderColor: str(b[`${prefix}CardBorderColor`], '#5865F2'),
        borderWidth: BORDER_W(b[`${prefix}CardBorderWidth`], 4),
        borderRadius: RADIUS(b[`${prefix}CardBorderRadius`], 0),

        avatarUrl: req.user.avatar
          ? `https://cdn.discordapp.com/avatars/${req.user.id}/${req.user.avatar}.png?size=512`
          : `https://cdn.discordapp.com/embed/avatars/0.png`,
        avatarSize: num(b[`${prefix}CardAvatarSize`], 160, 16, 500),
        avatarX: POS_OFFSET(b[`${prefix}CardAvatarX`], 0),
        avatarY: POS_OFFSET(b[`${prefix}CardAvatarY`], 80),
        avatarBorder: str(b[`${prefix}CardAvatarBorder`], '#5865F2'),
        avatarBorderW: BORDER_W(b[`${prefix}CardAvatarBorderW`], 6),
        avatarRound: bool(b[`${prefix}CardAvatarRound`]),

        username: bool(b[`${prefix}CardUsername`]) ? replace(b[prefix+'CardName'] || '{username}') : null,
        usernameColor: str(b[`${prefix}CardUsernameColor`], '#ffffff'),
        usernameSize: FONT_SIZE(b[`${prefix}CardUsernameSize`], 40),
        usernameX: POS_OFFSET(b[`${prefix}CardUsernameX`], 0),
        usernameY: POS_OFFSET(b[`${prefix}CardUsernameY`], 320),
        usernameFont: str(b[`${prefix}CardUsernameFont`], 'Inter'),
        usernameShadow: bool(b[`${prefix}CardUsernameShadow`]),

        title: replace(b[`${prefix}CardTitle`] || ''),
        titleColor: str(b[`${prefix}CardTitleColor`], '#ffffff'),
        titleSize: FONT_SIZE(b[`${prefix}CardTitleSize`], 56),
        titleX: POS_OFFSET(b[`${prefix}CardTitleX`], 0),
        titleY: POS_OFFSET(b[`${prefix}CardTitleY`], 275),
        titleFont: str(b[`${prefix}CardTitleFont`], 'Inter'),
        titleShadow: bool(b[`${prefix}CardTitleShadow`]),
        titleShadowColor: str(b[`${prefix}CardTitleShadowColor`], '#000000'),
        titleShadowBlur: BLUR(b[`${prefix}CardTitleShadowBlur`], 8),

        subtitle: replace(b[`${prefix}CardSubtitle`] || ''),
        subtitleColor: str(b[`${prefix}CardSubtitleColor`], '#ffffff'),
        subtitleSize: FONT_SIZE(b[`${prefix}CardSubtitleSize`], 32),
        subtitleX: POS_OFFSET(b[`${prefix}CardSubtitleX`], 0),
        subtitleY: POS_OFFSET(b[`${prefix}CardSubtitleY`], 355),
        subtitleFont: str(b[`${prefix}CardSubtitleFont`], 'Inter'),
        subtitleShadow: bool(b[`${prefix}CardSubtitleShadow`]),
        subtitleShadowColor: str(b[`${prefix}CardSubtitleShadowColor`], '#000000'),
        subtitleShadowBlur: BLUR(b[`${prefix}CardSubtitleShadowBlur`], 6),

        watermarkEnabled: bool(b[`${prefix}CardWatermarkEnabled`]),
        watermarkUrl: guild.icon
          ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=256`
          : null,
        watermarkSize: num(b[`${prefix}CardWatermarkSize`], 48, 8, 300),
        watermarkPos: str(b[`${prefix}CardWatermarkPos`], 'bottom-right') as any,
        watermarkOpacity: numF(b[`${prefix}CardWatermarkOpacity`], 0.5),
      });

      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'no-store');
      res.send(buffer);
    } catch (err: any) {
      console.error('Error generando preview:', err);
      res.status(500).json({ error: err.message });
    } finally {
      for (const file of Object.values(files).flat() as Express.Multer.File[]) {
        await unlink(file.path).catch(() => {});
      }
    }
  });

  router.post('/:id/test/:type', async (req: any, res) => {
    const { id, type } = req.params;
    if (!['welcome', 'goodbye'].includes(type)) {
      return res.status(400).json({ error: 'type debe ser welcome o goodbye' });
    }
    const guild = req.user.guilds.find((g: any) => g.id === id);
    if (!guild) return res.status(403).json({ error: 'Sin acceso' });

    try {
      const member = await botGuilds.get(id)!.members.fetch(req.user.id);
      if (type === 'welcome') await handleMemberAdd(member, true);
      else await handleMemberRemove(member, true);
      res.json({ ok: true, message: 'Prueba enviada' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.post('/:id/setup-verification', async (req: any, res) => {
    const guild = req.user.guilds.find((g: any) => g.id === req.params.id);
    if (!guild) return res.status(403).json({ error: 'Sin acceso' });

    const cfg = configs.get(guild.id);
    if (!cfg?.verificationEnabled || !cfg.verificationChannel || !cfg.verificationRoleId) {
      return res.status(400).json({ error: 'Falta habilitar la verificación o configurar canal/rol' });
    }

    if (!res.locals.canAssign(botGuilds.get(guild.id)?.roles.cache.get(cfg.verificationRoleId))) {
      return res.status(403).json({ error: 'No puedes asignar este rol.' });
    }
    try {
      await setupVerificationMessage(client, guild.id, cfg.verificationChannel, cfg.verificationRoleId,
        cfg.verificationMessage ?? '', cfg.verificationButtonText ?? 'Verificarme');
      res.json({ ok: true, message: 'Mensaje de verificación enviado' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });
  return router;
}
