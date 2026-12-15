const MIN_NAME = 3
const MAX_NAME = 50

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// tidy the name before checking: trim the ends, turn repeated spaces into one
const cleanName = (name) => String(name || '').trim().replace(/\s+/g, ' ')

// a word is letters, with single hyphens or apostrophes only between letters
const WORD = "\\p{L}+(?:['’\\-]\\p{L}+)*"
const PERSON_NAME = new RegExp(`^\\p{Lu}\\p{L}*(?:['’\\-]\\p{L}+)*(?: ${WORD})*$`, 'u')

// each function returns an ARRAY of messages (empty array = all good)

// buyers and riders: a person's name
const nameErrors = (name) => {
  const errs = []
  if (!name) return ['Name is required']
  if (name.length < MIN_NAME) errs.push(`Name must be at least ${MIN_NAME} characters`)
  if (name.length > MAX_NAME) errs.push(`Name must be ${MAX_NAME} characters or less`)

  const startsCapital = /^\p{Lu}/u.test(name)
  if (!startsCapital) errs.push('Name must start with a capital letter')

  if (!/^[\p{L}'’\- ]+$/u.test(name)) {
    errs.push('Name can only contain letters, spaces, hyphens and apostrophes')
  } else if (startsCapital && !PERSON_NAME.test(name)) {
    errs.push('Hyphens and apostrophes must be between letters')
  }
  return errs
}

// sellers: a business name
const businessNameErrors = (name) => {
  const errs = []
  if (!name) return ['Business name is required']
  if (name.length < MIN_NAME) errs.push(`Business name must be at least ${MIN_NAME} characters`)
  if (name.length > MAX_NAME) errs.push(`Business name must be ${MAX_NAME} characters or less`)
  if (!/^[\p{L}\p{N}]/u.test(name)) errs.push('Business name must start with a letter or number')
  if (!/^[\p{L}\p{N} &'’.,\-]*$/u.test(name)) {
    errs.push("Business name can only use letters, numbers, spaces and & ' - . ,")
  }
  return errs
}

const emailErrors = (email) => {
  const e = String(email || '').trim()
  if (!e) return ['Email is required']
  if (!EMAIL_RE.test(e)) return ['Enter a valid email']
  return []
}

const passwordErrors = (password) => {
  const p = String(password || '')
  const errs = []
  if (!p) return ['Password is required']
  if (p.length < 8) errs.push('Password must be at least 8 characters')
  if (p.length > 64) errs.push('Password must be 64 characters or less')
  if (/\s/.test(p)) errs.push('Password cannot contain spaces')
  if (!/[a-z]/.test(p)) errs.push('Password needs a small letter')
  if (!/[A-Z]/.test(p)) errs.push('Password needs a capital letter')
  if (!/\d/.test(p)) errs.push('Password needs a number')
  if (!/[^A-Za-z0-9\s]/.test(p)) errs.push('Password needs a special character')
  return errs
}

module.exports = { cleanName, nameErrors, businessNameErrors, emailErrors, passwordErrors }