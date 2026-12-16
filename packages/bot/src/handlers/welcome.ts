import type { GuildMember } from 'discord.js';
import { configs } from '../../../shared/src/index.ts';
import { sendAnnouncement } from './announcement.ts';
import { applyAutoRoles } from './autoRole.ts';
import { sendWelcomeDm } from './dm.ts';
import { getInviter } from './invites.ts';

export async function handleMemberAdd(member: GuildMember, test = false) {
  if (member.user.bot) return;

  const cfg = configs.get(member.guild.id);
  if (!cfg) {
    if (test) throw new Error('Activa el mensaje y selecciona un canal válido.');
    return;
  }

  if (!test && !cfg.rolesAfterVerification && cfg.welcomeAutoRoleEnabled && cfg.welcomeAutoRoleIds) {
    await applyAutoRoles(member, cfg.welcomeAutoRoleIds);
  }

  let inviterId: string | null = null;
  if (!test && cfg.welcomeTrackInvites) {
    inviterId = await getInviter(member.guild, member.id);
  }

  if (!test && cfg.welcomeDmEnabled && cfg.welcomeDmMessage) {
    const dmText = cfg.welcomeDmMessage
      .replaceAll('{user}', member.user.username)
      .replaceAll('{username}', member.user.username)
      .replaceAll('{server}', member.guild.name)
      .replaceAll('{count}', String(member.guild.memberCount))
      .replaceAll('{inviter}', inviterId ? (member.guild.members.cache.get(inviterId)?.user.username ?? cfg.inviteFallback) : cfg.inviteFallback);
    await sendWelcomeDm(member, dmText, cfg.welcomeDmTitle, cfg.welcomeDmColor);
  }

  await sendAnnouncement(member, cfg, 'welcome', test, inviterId);
}
