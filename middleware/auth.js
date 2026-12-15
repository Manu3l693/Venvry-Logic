const jwt = require('jsonwebtoken')

exports.requireAuth = (req, res, next) => {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) return res.status(401).json({ message: 'Not logged in' })

  try {
    const payload = jwt.verify(token, process.env.JWT_ACCESS_SECRET)
    if (payload.purpose) return res.status(401).json({ message: 'Invalid token' })
    req.user = { id: payload.sub, role: payload.role }
    next()
  } catch {
    res.status(401).json({ message: 'Session expired', code: 'TOKEN_EXPIRED' })
  }
}

exports.requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ message: 'Not allowed' })