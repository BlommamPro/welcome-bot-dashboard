import { GuildMember } from 'discord.js';

export async function sendWelcomeDm(member: GuildMember, message: string, title: string, color: string) {
  try {
    await member.send(title
      ? { embeds: [{ title, description: message.slice(0, 4096), color: parseInt(color.slice(1), 16) }] }
      : { content: message.slice(0, 2000) });
    console.log(`[DM] Enviado a ${member.user.tag}`);
  } catch (err) {
    console.warn(`No se pudo enviar DM a ${member.user.tag}:`, (err as Error).message);
  }
}