const {
  SlashCommandBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder, PermissionFlagsBits,
} = require('discord.js');
const { isModerator } = require('../middleware/permissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('create-task')
    .setDescription('Create a Reddit task (mod only).')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) => o.setName('type').setDescription('Task type').setRequired(true)
      .addChoices(
        { name: 'post', value: 'post' },
        { name: 'comment', value: 'comment' },
        { name: 'reply', value: 'reply' },
      ))
    .addBooleanOption((o) => o.setName('mega').setDescription('Mega task?').setRequired(true)),

  async execute(interaction) {
    if (!isModerator(interaction.member)) {
      return interaction.reply({ content: 'Moderators only.', ephemeral: true });
    }
    const type = interaction.options.getString('type');
    const mega = interaction.options.getBoolean('mega');

    const modal = new ModalBuilder()
      .setCustomId(`createTaskModal:${type}:${mega ? '1' : '0'}`)
      .setTitle(`New ${mega ? 'Mega ' : ''}${type} task`);

    const subreddit = new TextInputBuilder().setCustomId('subreddit').setLabel('Subreddit (no r/ prefix)').setStyle(TextInputStyle.Short).setRequired(true);
    const url = new TextInputBuilder().setCustomId('redditUrl').setLabel('Reddit target URL').setStyle(TextInputStyle.Short).setRequired(true);
    const meta = new TextInputBuilder().setCustomId('meta')
      .setLabel('Slots [| Expiry] [| $override] — expiry optional')
      .setPlaceholder('Examples: "10" · "10 | 2h" · "20 | - | 0.20"').setStyle(TextInputStyle.Short).setRequired(true);
    const instructions = new TextInputBuilder().setCustomId('instructions').setLabel('Instructions').setStyle(TextInputStyle.Paragraph).setRequired(false);
    const contents = new TextInputBuilder().setCustomId('contents')
      .setLabel(mega ? 'Contents (## Item 1 / ## Item 2 ...)' : 'Content (the single post/comment/reply)')
      .setStyle(TextInputStyle.Paragraph).setRequired(true);

    modal.addComponents(
      new ActionRowBuilder().addComponents(subreddit),
      new ActionRowBuilder().addComponents(url),
      new ActionRowBuilder().addComponents(meta),
      new ActionRowBuilder().addComponents(instructions),
      new ActionRowBuilder().addComponents(contents),
    );

    await interaction.showModal(modal);
  },
};
