const { Schema, model } = require('mongoose');

const ClaimSchema = new Schema(
  {
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true, index: true },
    contentId: { type: Schema.Types.ObjectId, ref: 'TaskContent', required: true, index: true },
    discordId: { type: String, required: true, index: true },
    // Optional during reservation phase — filled at finalize.
    redditUsername: { type: String, default: null, lowercase: true, index: true },

    // True between reserveSlot and finalizeClaim. While true, slot is locked but no real account assigned.
    accountPending: { type: Boolean, default: false, index: true },

    status: {
      type: String,
      enum: ['active', 'submitted', 'declined', 'expired', 'cancelled'],
      default: 'active',
      index: true,
    },
    deadline: { type: Date, required: true, index: true },
    reminderSent: { type: Boolean, default: false },
    declineReason: String,
    submissionId: { type: Schema.Types.ObjectId, ref: 'Submission', default: null },

    // Messages the bot posted into the user's ticket for this claim — wiped on expire/decline
    // so user loses access to task content if they didn't submit in time.
    ticketChannelId: { type: String, default: null },
    ticketMessageIds: { type: [String], default: [] },
  },
  { timestamps: true }
);

// One active claim per user per task
ClaimSchema.index(
  { taskId: 1, discordId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'active' } }
);

module.exports = model('Claim', ClaimSchema);
