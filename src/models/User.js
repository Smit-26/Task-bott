const { Schema, model } = require('mongoose');

const UserSchema = new Schema(
  {
    discordId: { type: String, required: true, unique: true, index: true },
    username: String,
    verified: { type: Boolean, default: false },
    ticketChannelId: { type: String, default: null },
    bannedUntil: { type: Date, default: null },
    stats: {
      claimed: { type: Number, default: 0 },
      submitted: { type: Number, default: 0 },
      declined: { type: Number, default: 0 },
      expired: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);

module.exports = model('User', UserSchema);
