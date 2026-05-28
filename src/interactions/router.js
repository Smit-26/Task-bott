// Central router for buttons, select menus, modal submits.
// CustomId convention: "verb:arg1:arg2..."

const handlers = {
  // Buttons
  claim: require('./buttons/claim'),
  claimCancel: require('./buttons/claimCancel'),
  submit: require('./buttons/submit'),
  decline: require('./buttons/decline'),
  pingmod: require('./buttons/pingmod'),
  verifyApprove: require('./buttons/verifyApprove'),
  verifyReject: require('./buttons/verifyReject'),

  // Select menus
  claimAccount: require('./selects/claimAccount'),

  // Modals
  createTaskModal: require('./modals/createTaskModal'),
  submitModal: require('./modals/submitModal'),
  declineModal: require('./modals/declineModal'),
  verifyAccountModal: require('./modals/verifyAccountModal'),
  verifyRejectModal: require('./modals/verifyRejectModal'),
};

async function route(interaction) {
  const id = interaction.customId || '';
  const [verb] = id.split(':');
  const h = handlers[verb];
  if (!h) return;
  return h.execute(interaction);
}

module.exports = { route };
