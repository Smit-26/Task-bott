const { Schema, model } = require('mongoose');

const RedditAccountSchema = new Schema(
  {
    redditUsername: { type: String, required: true, unique: true, index: true, lowercase: true, trim: true },
    discordId: { type: String, required: true, index: true },
    note: String,
    active: { type: Boolean, default: true },

    verificationStatus: {
      type: String,
      enum: ['unverified', 'pending', 'approved', 'rejected'],
      default: 'unverified',
      index: true,
    },
    profileUrl: { type: String, default: null },
    cqsPostUrl: { type: String, default: null },
    submittedAt: { type: Date, default: null },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: String, default: null },
    rejectionReason: { type: String, default: null },
    reviewMessageId: { type: String, default: null },
    reviewChannelId: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = model('RedditAccount', RedditAccountSchema);
