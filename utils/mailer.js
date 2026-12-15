const { Resend } = require('resend')

const resend = process.env.RESEND_API_KEY ? new Resend(process.env.RESEND_API_KEY) : null

const sendCodeEmail = async (to, code, purpose) => {
  const subject = purpose === 'verify' ? 'Verify your Venvry email' : 'Reset your Venvry password'
  const line = purpose === 'verify' ? 'Your verification code is' : 'Your password reset code is'

  // no API key: print it so you can keep building
  if (!resend) {
    console.log(`[DEV] ${subject} -> ${to}: ${code}`)
    return
  }

  const { error } = await resend.emails.send({
    from: process.env.MAIL_FROM,
    to,
    subject,
    html: `<div style="font-family:Arial,sans-serif">
      <p>${line}</p>
      <p style="font-size:32px;font-weight:800;letter-spacing:6px">${code}</p>
      <p>It expires in 10 minutes. If you didn't ask for it, ignore this email.</p>
    </div>`,
  })
  if (error) throw new Error(`Email failed: ${error.message}`)
}

module.exports = { sendCodeEmail }