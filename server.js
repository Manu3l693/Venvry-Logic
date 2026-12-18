const dns = require('dns');
dns.setServers(['8.8.8.8', '8.8.4.4']);

const express = require('express')
const cors = require('cors')
const dotenv = require('dotenv')
dotenv.config()

const connectDB = require('./connect/db')

// stop early with a clear message if something important is missing from .env
const required = ['MONGODB_URI', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'CODE_SECRET']
const missing = required.filter((key) => !process.env[key])
if (missing.length) {
    console.error(`Missing in .env: ${missing.join(', ')}`)
    process.exit(1)
}

const app = express()


// behind a proxy (Render, Railway, etc.) this lets the rate limiter see real IPs
app.set('trust proxy', 1)

app.use(cors())
app.use(express.json({ limit: '1mb' }))

// quick check that the server is alive
app.get('/api/health', (req, res) => res.json({ status: 'ok' }))

app.use('/api/auth', require('./routes/authRoutes'))

// unknown route
app.use((req, res) => {
    res.status(404).json({
        message: 'Route not found',
        code: 'NOT_FOUND',
        errors: [{ field: 'form', message: 'Route not found' }],
    })
})

// any error thrown inside a route lands here (Express 5 also catches async errors)
app.use((err, req, res, next) => {
    // broken JSON sent by the client
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({
            message: 'Invalid request body',
            code: 'BAD_JSON',
            errors: [{ field: 'form', message: 'Invalid request body' }],
        })
    }

    console.error(err)
    res.status(500).json({
        message: 'Something went wrong. Try again.',
        code: 'SERVER_ERROR',
        errors: [{ field: 'form', message: 'Something went wrong. Try again.' }],
    })
})

// connect to the database first, then start listening

const PORT = process.env.PORT || 5000

connectDB().then(() => {
    app.listen(PORT, () => {
        console.log(`Server is running on port ${PORT}`);
    })
})