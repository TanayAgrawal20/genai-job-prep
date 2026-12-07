const express = require("express")
const cookieParser = require("cookie-parser")
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const mongoSanitize = require("express-mongo-sanitize");

const app = express()

// Trust Render / reverse-proxy headers (required for express-rate-limit)
app.set("trust proxy", 1);

// 1. CORS FIRST - Must be before helmet, json, rate-limit
const allowedOrigins = [
    "http://localhost:5173",
    "http://localhost:3000",
    "https://genai-job-prep-chi.vercel.app",
    "https://genai-job-prep-backend.onrender.com",
    process.env.FRONTEND_URL
].filter(Boolean);

const ownVercelPreviewPattern = /^https:\/\/genai-job-prep(?:-[a-z0-9-]+)*\.vercel\.app$/;

const corsOptions = {
    origin: function (origin, callback) {
        if (!origin || allowedOrigins.includes(origin) || ownVercelPreviewPattern.test(origin)) {
            callback(null, true);
        } else {
            const err = new Error("Not allowed by CORS");
            err.status = 403;
            callback(err);
        }
    },
    credentials: true
};

app.use(cors(corsOptions));

// 2. SECURITY HEADERS - After CORS
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// 3. LIMIT BODY SIZE - Stop huge JD paste attacks
app.use(express.json({ limit: "1mb" }))
app.use(express.urlencoded({ extended: true, limit: "1mb" }))
app.use(cookieParser())

// 4. STOP NoSQL INJECTION (Express 5 safe: mutate body/params in place without reassigning read-only req.query)
app.use((req, res, next) => {
    if (req.body && typeof req.body === "object") {
        mongoSanitize.sanitize(req.body);
    }
    if (req.params && typeof req.params === "object") {
        mongoSanitize.sanitize(req.params);
    }
    next();
});

// 5. RATE LIMIT - Stop brute force on login/register + AI bill burn
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many authentication attempts, please try again after 15 minutes." }
});

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many requests, please try again after 15 minutes." }
});

/* require all the routes here */
const authRouter = require("./routes/auth.routes")
const interviewRouter = require("./routes/interview.routes")

/* using all the routes here - WITH LIMITERS */
app.use("/api/auth/login", authLimiter);
app.use("/api/auth/register", authLimiter);
app.use("/api/auth", authRouter);
app.use("/api/interview", apiLimiter, interviewRouter);

/* global JSON error handler */
app.use((err, req, res, next) => {
    console.error("Unhandled server error:", err);

    if (err.name === "MulterError") {
        const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        return res.status(status).json({
            message: err.code === "LIMIT_FILE_SIZE"
                ? "Uploaded file exceeds the 3MB limit."
                : err.message
        });
    }

    if (err.name === "CastError") {
        return res.status(400).json({ message: "Invalid ID format." });
    }

    const status = err.status || err.statusCode || 500;
    const isProd = process.env.NODE_ENV === "production";
    res.status(status).json({
        message: status >= 500 && isProd ? "Internal server error" : (err.message || "Internal server error")
    });
});

module.exports = app
