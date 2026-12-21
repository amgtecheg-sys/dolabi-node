const mongoose = require('mongoose');

const systemSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    value: { type: mongoose.Schema.Types.Mixed, required: true },
    approved: { type: Boolean, default: false },
    effectiveFrom: { type: Date, default: Date.now },
    updatedBy: { type: String, default: null },
  },
  { timestamps: true }
);

const settingHistorySchema = new mongoose.Schema(
  {
    key: { type: String, required: true, index: true },
    previousValue: { type: mongoose.Schema.Types.Mixed, default: null },
    nextValue: { type: mongoose.Schema.Types.Mixed, required: true },
    approved: { type: Boolean, default: false },
    changedBy: { type: String, default: null },
    reason: { type: String, maxlength: 500, default: null },
  },
  { timestamps: true }
);

const SystemSetting = mongoose.models.SystemSetting || mongoose.model('SystemSetting', systemSettingSchema);
const SettingHistory = mongoose.models.SettingHistory || mongoose.model('SettingHistory', settingHistorySchema);

module.exports = { SystemSetting, SettingHistory };
