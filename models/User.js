const mongoose = require('mongoose')

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['buyer', 'seller', 'rider', 'admin'], required: true },
    vehicle: { type: String, trim: true }, // riders only

    emailVerified: { type: Boolean, default: false },

    // one code at a time, for either verifying email or resetting password
    otp: {
      purpose: { type: String, enum: ['verify', 'reset'] },
      hash: String,
      expiresAt: Date,
      attempts: { type: Number, default: 0 },
    },

    refreshTokens: [{ hash: String, expiresAt: Date }],
  },
  { timestamps: true }
)

// the same email can have one account per role
userSchema.index({ email: 1, role: 1 }, { unique: true })

module.exports = mongoose.model('User', userSchema)