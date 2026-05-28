const { Schema, model } = require('mongoose');

const PaymentRecordSchema = new Schema(
  {
    discordId: { type: String, required: true, index: true },
    redditUsername: { type: String, required: true, lowercase: true, index: true },
    submissionId: { type: Schema.Types.ObjectId, ref: 'Submission', required: true, unique: true },
    amount: { type: Number, required: true },
    status: { type: String, enum: ['pending', 'paid', 'void'], default: 'pending', index: true },
    paidAt: Date,
    payoutBatchId: String,
  },
  { timestamps: true }
);

module.exports = model('PaymentRecord', PaymentRecordSchema);
