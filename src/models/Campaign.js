const { Schema, model } = require('mongoose');

const CAMPAIGN_STATUS = ['active', 'completed', 'cancelled'];

const CampaignSchema = new Schema(
  {
    campaignCode: { type: String, required: true, unique: true, index: true },
    subreddit:    { type: String, required: true, lowercase: true, trim: true, index: true },
    postUrl:      { type: String, default: null },
    commentIntervalMinutes: { type: Number, default: 10, min: 0 },
    lastCommentSubmittedAt: { type: Date, default: null },
    status:       { type: String, enum: CAMPAIGN_STATUS, default: 'active', index: true },
    createdBy:    { type: String, required: true },
    sourceSheetRow: { type: Number, default: null },
    mirrorSheetRow: { type: Number, default: null },
  },
  { timestamps: true }
);

CampaignSchema.statics.STATUS = CAMPAIGN_STATUS;

module.exports = model('Campaign', CampaignSchema);
