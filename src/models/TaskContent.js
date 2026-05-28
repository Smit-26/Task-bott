const { Schema, model } = require('mongoose');

// One row per piece of unique content for a task.
// For single tasks, exactly one TaskContent per Task.
// For mega tasks, N TaskContents (== totalSlots).
const TaskContentSchema = new Schema(
  {
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true, index: true },
    index: { type: Number, required: true }, // order within task
    body: { type: String, required: true },

    // Lifecycle
    status: {
      type: String,
      enum: ['available', 'assigned', 'submitted'],
      default: 'available',
      index: true,
    },
    assignedTo: { type: String, default: null }, // discord user id
    assignedRedditAccount: { type: String, default: null },
    claimId: { type: Schema.Types.ObjectId, ref: 'Claim', default: null },
    assignedAt: Date,
  },
  { timestamps: true }
);

TaskContentSchema.index({ taskId: 1, status: 1 });
TaskContentSchema.index({ taskId: 1, index: 1 }, { unique: true });

module.exports = model('TaskContent', TaskContentSchema);
