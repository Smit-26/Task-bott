const logger = require('../utils/logger');
const router = require('../interactions/router');

module.exports = {
  name: 'interactionCreate',
  async execute(interaction, client) {
    try {
      if (interaction.isChatInputCommand()) {
        const cmd = client.commands.get(interaction.commandName);
        if (!cmd) return;
        await cmd.execute(interaction);
        return;
      }
      await router.route(interaction);
    } catch (err) {
      logger.error({ err, customId: interaction.customId, cmd: interaction.commandName }, 'interaction failed');
      const msg = { content: `❌ ${err.message || 'Something went wrong.'}`, ephemeral: true };
      if (interaction.deferred || interaction.replied) await interaction.followUp(msg).catch(() => {});
      else await interaction.reply(msg).catch(() => {});
    }
  },
};
