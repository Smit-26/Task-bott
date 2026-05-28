const { Schema, model } = require('mongoose');

const SubmissionSchema = new Schema(
  {
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true, index: true },
    claimId: { type: Schema.Types.ObjectId, ref: 'Claim', required: true, unique: true },
    contentId: { type: Schema.Types.ObjectId, ref: 'TaskContent', required: true },
    discordId: { type: String, required: true, index: true },
    redditUsername: { type: String, required: true, lowercase: true, index: true },

    submissionUrl: { type: String, required: true },
    submissionUrlNormalized: { type: String, required: true },
    notes: String,

    status: {
      type: String,
      enum: ['pending_review', 'approved', 'rejected'],
      default: 'pending_review',
      index: true,
    },
    liveStatus: {
      type: String,
      enum: ['unchecked', 'live', 'removed', 'filtered'],
      default: 'unchecked',
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ['unpayable', 'pending', 'paid'],
      default: 'unpayable',
      index: true,
    },
    payAmount: { type: Number, default: 0 },
    moderatorNotes: String,

    sheetRow: { type: Number, default: null }, // 1-based row in sheet for updates
    sheetSynced: { type: Boolean, default: false },

    liveCheckedAt: { type: Date, default: null },
    liveCheckAttempts: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Anti-duplicate: same normalized URL cannot be submitted twice within same task
SubmissionSchema.index({ taskId: 1, submissionUrlNormalized: 1 }, { unique: true });
// Cross-task duplicate URL guard
SubmissionSchema.index({ submissionUrlNormalized: 1 });

module.exports = model('Submission', SubmissionSchema);
