const mongoose = require("mongoose");

const ReturnRequestSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true
  },
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Order",
    required: true,
    index: true
  },
  requestType: {
    type: String,
    enum: ['return', 'cancellation'],
    required: true
  },
  reason: {
    type: String,
    required: true,
    maxlength: 1000
  },
  status: {
    type: String,
    enum: ['pending', 'in_review', 'approved', 'rejected', 'completed'],
    default: 'pending'
  },
  adminNote: {
    type: String,
    default: ""
  }
}, { timestamps: true });

module.exports = mongoose.model("ReturnRequest", ReturnRequestSchema);
