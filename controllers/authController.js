const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const User = require('../models/User')
const { hash, issueCode, checkCode, clearCode } = require('../utils/codes')
const { sendCodeEmail } = require('../utils/mailer')
const { sessionFor, signReset } = require('../utils/tokens')
const {
  cleanName, nameErrors, businessNameErrors, emailErrors, passwordErrors,
} = require('../utils/validators')

const ROLES = ['buyer', 'seller', 'rider'] // admin accounts are never created from the app

const publicUser = (u) => ({
  id: u.id, name: u.name, email: u.email, role: u.role, emailVerified: u.emailVerified,
})

// one error, in the standard shape: { message, code, errors: [{ field, message }] }
const fail = (res, status, message, code, field = 'form') =>
  res.status(status).json({ message, code, errors: [{ field, message }] })

// several errors at once (validation)
const failMany = (res, errors) =>
  res.status(400).json({ message: 'Please fix the highlighted fields', code: 'VALIDATION_ERROR', errors })

// turns arrays of messages into [{ field, message }, ...]
const toErrors = (field, messages) => messages.map((message) => ({ field, message }))

const codeError = (res, result) => {
  if (result === 'expired') return fail(res, 400, 'That code has expired. Request a new one.', 'CODE_EXPIRED', 'code')
  if (result === 'locked') return fail(res, 429, 'Too many wrong tries. Request a new code.', 'CODE_LOCKED', 'code')
  return fail(res, 400, 'That code is not correct.', 'CODE_INVALID', 'code')
}

const EMAIL_TAKEN = 'This email is already registered. Use a different email or log in.'

// one email = one account, whatever the role
const findUser = (email) =>
  User.findOne({ email: String(email || '').toLowerCase().trim() })

// POST /api/auth/register
exports.register = async (req, res) => {
  const { email, password, role, vehicle } = req.body
  if (!ROLES.includes(role)) return fail(res, 400, 'Invalid role', 'INVALID_ROLE')

  // sellers register a business name, buyers and riders a person's name
  const name = cleanName(req.body.name)

  const errors = [
    ...toErrors('name', role === 'seller' ? businessNameErrors(name) : nameErrors(name)),
    ...toErrors('email', emailErrors(email)),
    ...toErrors('password', passwordErrors(password)),
    ...(role === 'rider' && !vehicle ? toErrors('vehicle', ['Choose your vehicle']) : []),
  ]
  if (errors.length) return failMany(res, errors)

  // a verified account with this email (any role) blocks the sign-up
  const existing = await findUser(email)
  if (existing?.emailVerified) {
    return fail(res, 409, EMAIL_TAKEN, 'EMAIL_TAKEN', 'email')
  }

  // an unverified leftover from a failed sign-up is simply overwritten (role included)
  const user = existing || new User({ email })
  user.role = role
  user.name = name
  user.passwordHash = await bcrypt.hash(password, 12)
  user.vehicle = role === 'rider' ? vehicle : undefined

  const code = issueCode(user, 'verify')

  try {
    await user.save()
  } catch (err) {
    // two sign-ups with the same email at the same moment
    if (err.code === 11000) return fail(res, 409, EMAIL_TAKEN, 'EMAIL_TAKEN', 'email')
    throw err
  }

  await sendCodeEmail(user.email, code, 'verify')

  res.status(201).json({ message: 'Code sent', email: user.email, role })
}

// POST /api/auth/verify-email
exports.verifyEmail = async (req, res) => {
  const { email, code } = req.body
  const user = await findUser(email)
  if (!user) return fail(res, 400, 'That code is not correct.', 'CODE_INVALID', 'code')

  const result = checkCode(user, 'verify', String(code || ''))
  if (result !== 'ok') {
    await user.save() // keeps the attempt count
    return codeError(res, result)
  }

  user.emailVerified = true
  clearCode(user)
  const session = sessionFor(user)
  await user.save()

  res.json({ user: publicUser(user), ...session })
}

// POST /api/auth/resend-code   { email, purpose: 'verify' | 'reset' }
exports.resendCode = async (req, res) => {
  const { email, purpose } = req.body
  if (!['verify', 'reset'].includes(purpose)) return fail(res, 400, 'Invalid request', 'INVALID_REQUEST')

  const user = await findUser(email)
  // same reply whether or not the account exists, so emails can't be guessed
  if (user && (purpose === 'reset' || !user.emailVerified)) {
    // 60 second cooldown
    const sentAt = user.otp?.expiresAt ? user.otp.expiresAt.getTime() - 10 * 60 * 1000 : 0
    if (Date.now() - sentAt < 60 * 1000) {
      return fail(res, 429, 'Wait a minute before asking again', 'TOO_SOON', 'code')
    }

    const code = issueCode(user, purpose)
    await user.save()
    await sendCodeEmail(user.email, code, purpose)
  }
  res.json({ message: 'If that account exists, a code was sent' })
}

// POST /api/auth/login
exports.login = async (req, res) => {
  const { email, password, role } = req.body
  if (!ROLES.includes(role)) return fail(res, 400, 'Invalid role', 'INVALID_ROLE')

  const user = await findUser(email)
  const ok = user && (await bcrypt.compare(password || '', user.passwordHash))
  if (!ok) return fail(res, 401, 'Wrong email or password', 'BAD_CREDENTIALS', 'password')

  // right email and password, but the wrong role's login page
  if (user.role !== role) {
    return fail(
      res, 403,
      `This email belongs to a ${user.role} account. Log in from the ${user.role} page.`,
      'WRONG_ROLE', 'form'
    )
  }

  if (!user.emailVerified) {
    const code = issueCode(user, 'verify')
    await user.save()
    await sendCodeEmail(user.email, code, 'verify')
    return fail(res, 403, 'Verify your email to continue', 'EMAIL_NOT_VERIFIED', 'form')
  }

  const session = sessionFor(user)
  await user.save()
  res.json({ user: publicUser(user), ...session })
}

// POST /api/auth/forgot-password
exports.forgotPassword = async (req, res) => {
  const { email } = req.body

  const errors = toErrors('email', emailErrors(email))
  if (errors.length) return failMany(res, errors)

  const user = await findUser(email)

  if (user && user.emailVerified) {
    const code = issueCode(user, 'reset')
    await user.save()
    await sendCodeEmail(user.email, code, 'reset')
  }
  // same reply either way
  res.json({ message: 'If that account exists, a code was sent' })
}

// POST /api/auth/verify-reset-code
exports.verifyResetCode = async (req, res) => {
  const { email, code } = req.body
  const user = await findUser(email)
  if (!user) return fail(res, 400, 'That code is not correct.', 'CODE_INVALID', 'code')

  const result = checkCode(user, 'reset', String(code || ''))
  if (result !== 'ok') {
    await user.save()
    return codeError(res, result)
  }

  clearCode(user)
  await user.save()
  res.json({ resetToken: signReset(user) })
}

// POST /api/auth/reset-password   { resetToken, newPassword }
exports.resetPassword = async (req, res) => {
  const { resetToken, newPassword } = req.body

  const errors = toErrors('password', passwordErrors(newPassword))
  if (errors.length) return failMany(res, errors)

  let payload
  try {
    payload = jwt.verify(resetToken || '', process.env.JWT_ACCESS_SECRET)
    if (payload.purpose !== 'reset') throw new Error()
  } catch {
    return fail(res, 400, 'Reset link expired. Start again.', 'RESET_EXPIRED')
  }

  const user = await User.findById(payload.sub)
  if (!user) return fail(res, 400, 'Reset link expired. Start again.', 'RESET_EXPIRED')

  user.passwordHash = await bcrypt.hash(newPassword, 12)
  user.refreshTokens = [] // logs the account out of every device
  await user.save()

  res.json({ message: 'Password updated' })
}

// POST /api/auth/refresh   { refreshToken }
exports.refresh = async (req, res) => {
  const { refreshToken } = req.body
  if (!refreshToken) return fail(res, 401, 'No refresh token', 'REFRESH_INVALID')

  const h = hash(refreshToken)
  const user = await User.findOne({ 'refreshTokens.hash': h })
  const stored = user?.refreshTokens.find((t) => t.hash === h)
  if (!user || stored.expiresAt < new Date()) return fail(res, 401, 'Session expired', 'REFRESH_INVALID')

  // rotate: the old refresh token stops working
  user.refreshTokens = user.refreshTokens.filter((t) => t.hash !== h)
  const session = sessionFor(user)
  await user.save()

  res.json({ user: publicUser(user), ...session })
}

// POST /api/auth/logout   { refreshToken }
exports.logout = async (req, res) => {
  const { refreshToken } = req.body
  if (refreshToken) {
    await User.updateOne(
      { 'refreshTokens.hash': hash(refreshToken) },
      { $pull: { refreshTokens: { hash: hash(refreshToken) } } }
    )
  }
  res.json({ message: 'Logged out' })
}

// GET /api/auth/me
exports.me = async (req, res) => {
  const user = await User.findById(req.user.id)
  if (!user) return fail(res, 401, 'Not logged in', 'NOT_LOGGED_IN')
  res.json({ user: publicUser(user) })
}