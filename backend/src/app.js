const express = require("express")
const cookieParser = require("cookie-parser")
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const mongoSanitize = require("express-mongo-sanitize");

const app = express()

// 1. SECURITY HEADERS - Fixes your D grade on backend too
app.use(helmet());

// 2. LIMIT BODY SIZE - Stop huge JD paste attacks
app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: true, limit: '1mb' }))
app.use(cookieParser())

// 3. STOP NoSQL INJECTION - Important for 【entity-MongoDB¦canonical_name=MongoDB】 + JD/Resume text
app.use(mongoSanitize());

// 4. CORS - FIXED: No longer allows everyone
const allowedOrigins = [
    "http://localhost:5173",
    "http://localhost:3000",
    "https://genai-job-prep-chi.vercel.app",
    process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
    origin: function (origin, callback) {
        // Allow Postman / no origin (for testing) and your allowed list
        if (!origin || allowedOrigins.includes(origin) || origin.endsWith(".vercel.app")) {
            callback(null, true);
        } else {
            // THIS WAS YOUR BUG - before it was callback(null, true) here too
            callback(new Error("Not allowed by CORS"));
        }
    },
    credentials: true
}))

// 5. RATE LIMIT - Stop brute force on login + AI bill burn

// Strict limit for Auth (login/register) - 10 tries per 15 mins
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: { message: "Too many login attempts, try after 15 mins" }
});

// Normal limit for Interview / Score check - 30 per 15 mins
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: { message: "Too many requests, try after 15 mins" }
});

/* require all the routes here */
const authRouter = require("./routes/auth.routes")
const interviewRouter = require("./routes/interview.routes")

/* using all the routes here - WITH LIMITERS */
app.use("/api/auth", authLimiter, authRouter);
app.use("/api/interview", apiLimiter, interviewRouter);

/* global JSON error handler */
app.use((err, req, res, next) => {
    console.error("Unhandled server error:", err);
    const status = err.status || err.statusCode || 500;
    res.status(status).json({
        message: err.message || "Internal server error"
    });
});

module.exports = app