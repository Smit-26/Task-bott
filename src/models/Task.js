const { Schema, model } = require('mongoose');

const TASK_TYPES = ['post', 'comment', 'reply'];
const TASK_STATUS = ['scheduled', 'open', 'closed', 'expired', 'completed', 'deleted'];

const TaskSchema = new Schema(
  {
    taskCode: { type: String, required: true, unique: true, index: true }, // human-friendly ID
    type: { type: String, enum: TASK_TYPES, required: true },
    mega: { type: Boolean, default: false },
    subreddit: { type: String, required: true, lowercase: true, trim: true, index: true },
    redditUrl: { type: String, required: true },
    instructions: { type: String, default: '' },

    totalSlots: { type: Number, required: true, min: 1 },
    claimedCount: { type: Number, default: 0 },
    submittedCount: { type: Number, default: 0 },

    payOverride: { type: Number, default: null },
    expiresAt: { type: Date, default: null, index: true },     // optional; null = open-ended

    status: { type: String, enum: TASK_STATUS, default: 'open', index: true },

    createdBy: { type: String, required: true }, // moderator discord id
    broadcastChannelId: String,
    broadcastMessageId: String,
    // Post-full-claim "Claimed by ..." announce message (set by announceClaimAndExpire,
    // self-deletes after 5 min). Tracked so cancel-campaign can wipe early.
    announceChannelId: String,
    announceMessageId: String,

    restrictRecentSubreddit: { type: Boolean, default: true },

    // Phase 1 additions
    releaseAt: { type: Date, default: null, index: true },     // null/now -> broadcast immediately
    claimTimeoutMinutes: { type: Number, default: null },      // null -> per-type config default
    sourceSheetRow: { type: Number, default: null },           // row in Bulk_Input (back-write)
    mirrorSheetRow: { type: Number, default: null },           // row in Tasks mirror tab (in-place updates)

    // Phase 2: campaign linkage
    campaignId:       { type: Schema.Types.ObjectId, ref: 'Campaign', default: null, index: true },
    campaignRole:     { type: String, enum: ['post', 'comment', null], default: null },
    commentSlotIndex: { type: Number, default: null },
  },
  { timestamps: true }
);

TaskSchema.statics.TYPES = TASK_TYPES;
TaskSchema.statics.STATUS = TASK_STATUS;

module.exports = model('Task', TaskSchema);
