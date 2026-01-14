const mongoose = require('mongoose');

const versionSchema = new mongoose.Schema({
  document: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Document',
    required: true
  },
  content: {
    type: String,
    default: ''
  },
  title: {
    type: String,
    required: true
  },
  versionNumber: {
    type: Number,
    required: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  description: {
    type: String,
    default: 'Auto-saved version'
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Index for faster queries
versionSchema.index({ document: 1, versionNumber: -1 });
versionSchema.index({ document: 1, createdAt: -1 });

module.exports = mongoose.model('Version', versionSchema);
