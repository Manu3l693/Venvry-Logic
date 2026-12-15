const crypto = require('crypto')

const CODE_TTL_MS = 10 * 60 * 1000 // 10 minutes
const MAX_ATTEMPTS = 5

const hash = (value) =>
  crypto.createHmac('sha256', process.env.CODE_SECRET).update(String(value)).digest('hex')

const generateCode = () => String(crypto.randomInt(0, 1000000)).padStart(6, '0')

const safeEqual = (a, b) => {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}

// create a code on the user document (caller saves) and return the plain code
const issueCode = (user, purpose) => {
  const code = generateCode()
  user.otp = { purpose, hash: hash(code), expiresAt: new Date(Date.now() + CODE_TTL_MS), attempts: 0 }
  return code
}

// returns 'ok' | 'invalid' | 'expired' | 'locked'
const checkCode = (user, purpose, code) => {
  const otp = user.otp
  if (!otp || otp.purpose !== purpose || !otp.hash) return 'invalid'
  if (otp.expiresAt < new Date()) return 'expired'
  if (otp.attempts >= MAX_ATTEMPTS) return 'locked'
  if (!safeEqual(hash(code), otp.hash)) {
    otp.attempts += 1
    return 'invalid'
  }
  return 'ok'
}

const clearCode = (user) => { user.otp = undefined }

module.exports = { hash, issueCode, checkCode, clearCode }