const { Schema, model } = require('mongoose');

const AuditLogSchema = new Schema(
  {
    actor: String, // discord id (user or 'system')
    action: { type: String, required: true, index: true },
    target: String, // taskId/claimId/etc as string
    meta: Schema.Types.Mixed,
  },
  { timestamps: true }
);

module.exports = model('AuditLog', AuditLogSchema);
