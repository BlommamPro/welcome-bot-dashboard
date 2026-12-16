import type { GuildMember, PartialGuildMember } from 'discord.js';
import { configs } from '../../../shared/src/index.ts';
import { sendAnnouncement } from './announcement.ts';

export async function handleMemberRemove(member: GuildMember | PartialGuildMember, test = false) {
  const cfg = configs.get(member.guild.id);
  if (!cfg) {
    if (test) throw new Error('Configura la despedida primero.');
    return;
  }
  await sendAnnouncement(member, cfg, 'goodbye', test);
}
