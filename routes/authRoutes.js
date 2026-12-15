const router = require('express').Router()
const rateLimit = require('express-rate-limit')
const c = require('../controllers/authController')
const { requireAuth } = require('../middleware/auth')

// slows down guessing: 20 requests per 15 minutes per IP on the sensitive routes
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message: 'Too many attempts. Try again in a few minutes.',
    code: 'RATE_LIMITED',
    errors: [{ field: 'form', message: 'Too many attempts. Try again in a few minutes.' }],
  },
})

router.post('/register', limiter, c.register)
router.post('/verify-email', limiter, c.verifyEmail)
router.post('/resend-code', limiter, c.resendCode)
router.post('/login', limiter, c.login)
router.post('/forgot-password', limiter, c.forgotPassword)
router.post('/verify-reset-code', limiter, c.verifyResetCode)
router.post('/reset-password', limiter, c.resetPassword)
router.post('/refresh', c.refresh)
router.post('/logout', c.logout)
router.get('/me', requireAuth, c.me)

module.exports = router