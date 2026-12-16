import { installLogs } from './handlers/logs.ts';
import {
  Client, Options, Partials,
  GatewayIntentBits,
  Events,
  REST,
  Routes,
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  EmbedBuilder, MessageFlags,
  PermissionFlagsBits,
  ButtonInteraction,
} from 'discord.js';
import { allowed, configs } from '../../shared/src/index.ts';
import { handleMemberAdd } from './handlers/welcome.ts';
import { handleMemberRemove } from './handlers/goodbye.ts';
import { startDashboard } from '../../dashboard/src/index.ts';
import { initAllInvites, cacheGuildInvites } from './handlers/invites.ts';
import { handleVerifyButton, VERIFY_BUTTON_PREFIX } from './handlers/verification.ts';

if (!allowed.size || [...allowed].some(id => !/^\d{17,20}$/.test(id))) throw new Error('Configura GUILD_IDS en .env');
for (const key of ['DISCORD_TOKEN', 'CLIENT_ID']) {
  if (!process.env[key]) throw new Error('Falta ' + key);
}

const client = new Client({
  partials: [Partials.GuildMember, Partials.Message, Partials.User],
  makeCache: Options.cacheWithLimits({
    ...Options.DefaultMakeCacheSettings,
    MessageManager: 0,
    GuildMemberManager: { maxSize: 100, keepOverLimit: m => m.id === m.client.user.id },
  }),
  allowedMentions: { parse: ['users'] },
  intents: [
    GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.GuildExpressions, GatewayIntentBits.GuildModeration, GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildInvites,
    ...(process.env.MESSAGE_CONTENT === 'true' ? [GatewayIntentBits.MessageContent] : []),
    GatewayIntentBits.DirectMessages,
  ],
});

installLogs(client);

const commands = [
  new SlashCommandBuilder()
    .setName('test')
    .setDescription('Prueba el mensaje de bienvenida o despedida')
    .addStringOption(opt =>
      opt.setName('tipo')
        .setDescription('Qué quieres probar')
        .setRequired(true)
        .addChoices(
          { name: 'Bienvenida', value: 'welcome' },
          { name: 'Despedida', value: 'goodbye' },
        )
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .toJSON(),
  new SlashCommandBuilder()
    .setName('config')
    .setDescription('Muestra la configuración actual del bot en este servidor')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .toJSON(),
];

async function registerCommands() {
  try {
    const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN!);
    await rest.put(
      Routes.applicationCommands(process.env.CLIENT_ID!),
      { body: commands },
    );
    console.log('✅ Comandos slash registrados');
  } catch (err) {
    console.error('Error registrando comandos:', err);
  }
}

async function handleChatCommand(interaction: ChatInputCommandInteraction) {
  if (!interaction.guild) {
    return interaction.reply({ content: 'Este comando solo funciona en servidores.', flags: MessageFlags.Ephemeral });
  }

  if (interaction.commandName === 'test') {
    const tipo = interaction.options.getString('tipo', true);
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const member = await interaction.guild.members.fetch(interaction.user.id);
    try {
      if (tipo === 'welcome') await handleMemberAdd(member, true);
      else await handleMemberRemove(member, true);
      await interaction.editReply({ content: `✅ Test de ${tipo} enviado.` });
    } catch (err: any) {
      await interaction.editReply({ content: `❌ Error: ${err.message}` });
    }
    return;
  }

  if (interaction.commandName === 'config') {
    const cfg = configs.get(interaction.guild.id);
    if (!cfg) {
      return interaction.reply({ content: 'No hay configuración todavía.', flags: MessageFlags.Ephemeral });
    }
    const embed = new EmbedBuilder()
      .setColor('#5865F2')
      .setTitle(`Configuración — ${interaction.guild.name}`)
      .addFields(
        {
          name: '👋 Bienvenida',
          value: cfg.welcomeEnabled
            ? `🟢 **ON** · <#${cfg.welcomeChannel ?? '?'}>\n${(cfg.welcomeMessage ?? '').slice(0, 100)}`
            : '⚪ OFF',
        },
        {
          name: '🚪 Despedida',
          value: cfg.goodbyeEnabled
            ? `🟢 **ON** · <#${cfg.goodbyeChannel ?? '?'}>`
            : '⚪ OFF',
        },
        {
          name: '🎭 Auto-rol',
          value: cfg.welcomeAutoRoleEnabled
            ? `🟢 **ON** · ${cfg.welcomeAutoRoleIds.split(',').map(id => `<@&${id.trim()}>`).join(' ')}`
            : '⚪ OFF',
        },
        {
          name: '✉️ DM de bienvenida',
          value: cfg.welcomeDmEnabled ? '🟢 ON' : '⚪ OFF',
        },
        {
          name: '📋 Registros',
          value: cfg.logsEnabled ? '🟢 ON · ' + cfg.logGroups.split(',').filter(Boolean).length + ' categorías' : '⚪ OFF',
        },
        {
          name: '🔒 Verificación',
          value: cfg.verificationEnabled
            ? `🟢 **ON** · <#${cfg.verificationChannel ?? '?'}>`
            : '⚪ OFF',
        },
      )
      .setTimestamp();
    return interaction.reply({ embeds: [embed], flags: MessageFlags.Ephemeral });
  }
}

client.once(Events.ClientReady, async (c) => {
  console.log(`✅ Bot listo como ${c.user.tag}`);
  if (process.env.DASHBOARD !== 'false') startDashboard(client);
  await registerCommands();
  await initAllInvites(client);

});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.guildId || !allowed.has(interaction.guildId)) return;
  if (interaction.isChatInputCommand()) {
    await handleChatCommand(interaction).catch(console.error);
  } else if (interaction.isButton() && interaction.customId.startsWith(VERIFY_BUTTON_PREFIX)) {
    await handleVerifyButton(interaction as ButtonInteraction).catch(console.error);
  }
});

client.on(Events.GuildMemberAdd, (member) => {
  if (allowed.has(member.guild.id)) handleMemberAdd(member).catch(console.error);
});

client.on(Events.GuildMemberRemove, (member) => {
  if (allowed.has(member.guild.id)) handleMemberRemove(member).catch(console.error);
});

client.on(Events.InviteCreate, (invite) => {
  if (invite.guild && 'invites' in invite.guild && allowed.has(invite.guild.id)) cacheGuildInvites(invite.guild).catch(console.error);
});
client.on(Events.InviteDelete, (invite) => {
  if (invite.guild && 'invites' in invite.guild && allowed.has(invite.guild.id)) cacheGuildInvites(invite.guild).catch(console.error);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await client.destroy();
    configs.close();
    process.exit(0);
  });
}
await client.login(process.env.DISCORD_TOKEN);