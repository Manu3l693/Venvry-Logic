const jwt = require('jsonwebtoken')
const crypto = require('crypto')
const { hash } = require('./codes')

const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000

const signAccess = (user) =>
  jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_ACCESS_SECRET, { expiresIn: '15m' })

const signReset = (user) =>
  jwt.sign({ sub: user.id, purpose: 'reset' }, process.env.JWT_ACCESS_SECRET, { expiresIn: '10m' })

// creates a refresh token, stores only its hash on the user (caller saves)
const issueRefresh = (user) => {
  const token = crypto.randomBytes(48).toString('hex')
  user.refreshTokens = (user.refreshTokens || [])
    .filter((t) => t.expiresAt > new Date())
    .slice(-9) // keep at most 10 devices
  user.refreshTokens.push({ hash: hash(token), expiresAt: new Date(Date.now() + REFRESH_TTL_MS) })
  return token
}

const sessionFor = (user) => ({
  accessToken: signAccess(user),
  refreshToken: issueRefresh(user),
})

module.exports = { signAccess, signReset, issueRefresh, sessionFor }