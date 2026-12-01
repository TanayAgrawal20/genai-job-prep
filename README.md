# GenAI JobPrep

GenAI JobPrep is an AI-powered interview preparation app. Provide a target job description and either a PDF resume or a short self-description to get a personalized interview report, preparation roadmap, and job-tailored resume PDF.

## Features

- Register and log in with an account.
- Generate an interview report using a job description and candidate profile.
- Upload a PDF resume (up to 3 MB) or enter a self-description instead.
- Review an AI-generated profile-to-role match score.
- Explore technical and behavioral interview questions, including the interviewer's intent and suggested answers.
- Identify skill gaps with low, medium, or high severity.
- Follow a day-by-day preparation plan.
- Download a tailored resume as a PDF.
- Revisit recent interview plans from the dashboard.

## Tech stack

| Area | Technologies |
| --- | --- |
| Frontend | React, Vite, React Router, Tailwind CSS, Axios |
| Backend | Node.js, Express |
| Database | MongoDB with Mongoose |
| AI | Google Gemini through the Google GenAI SDK |
| PDF processing | `pdf-parse` for uploaded resumes; Puppeteer for generated resume PDFs |
| Authentication | JSON Web Tokens, HTTP-only cookies, and bcrypt password hashing |

## Project structure

```text
.
├── backend/
│   ├── server.js
│   └── src/
│       ├── config/          # Database connection
│       ├── controllers/     # Authentication and interview handlers
│       ├── middlewares/     # Authentication and PDF upload handling
│       ├── models/          # User and interview report models
│       ├── routes/          # API routes
│       └── services/        # Gemini and PDF generation
└── frontend/
    └── src/
        ├── features/auth/       # Registration, login, and auth state
        └── features/interview/  # Dashboard, reports, and interview state
```

## Prerequisites

- Node.js and npm
- A MongoDB database (local or hosted)
- A Google Gemini API key

Install dependencies independently for the backend and frontend:

```bash
cd backend
npm install

cd ../frontend
npm install
```

## Configuration

Create `backend/.env` with the following values:

```dotenv
MONGO_URI=mongodb://127.0.0.1:27017/genai-job-prep
JWT_SECRET=replace-with-a-long-random-secret
GOOGLE_GENAI_API_KEY=your-google-gemini-api-key
FRONTEND_URL=http://localhost:5173
```

`MONGO_URI`, `JWT_SECRET`, and `GOOGLE_GENAI_API_KEY` are required for the backend to connect to MongoDB, sign authentication tokens, and generate AI content. `FRONTEND_URL` is used when configuring the frontend origin for deployment; local development also allows `http://localhost:5173`.

For local frontend development, create `frontend/.env`:

```dotenv
VITE_API_URL=http://localhost:3000
```

The frontend has a hosted backend URL as its default API base. Setting `VITE_API_URL` ensures a local frontend sends requests to your local backend.

Do not commit `.env` files or real API keys. The repository's `.gitignore` excludes environment files.

## Run locally

Open two terminals from the project root.

**Terminal 1 — backend:**

```bash
cd backend
npm run dev
```

The Express server listens on `http://localhost:3000`.

**Terminal 2 — frontend:**

```bash
cd frontend
npm run dev
```

Vite prints the local frontend URL when it starts (typically `http://localhost:5173`). Open that URL, create an account, and generate an interview plan from the dashboard.

## How to use

1. Register or log in.
2. From the dashboard, paste a target job description.
3. Add a candidate profile by uploading a PDF resume or entering a self-description.
4. Generate the interview strategy.
5. Review the match score, skill gaps, technical and behavioral questions, and preparation roadmap.
6. Use **Download Resume** to generate a tailored resume PDF.

## API

The backend API is served from `http://localhost:3000`. Protected endpoints accept the authentication token in the HTTP-only `token` cookie or an `Authorization: Bearer <token>` header.

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Create an account with `username`, `email`, and `password`. |
| `POST` | `/api/auth/login` | Public | Log in with `email` and `password`. |
| `GET` | `/api/auth/logout` | Public | Clear the login cookie and invalidate its token. |
| `GET` | `/api/auth/get-me` | Authenticated | Get the current user's details. |
| `POST` | `/api/interview/` | Authenticated | Generate a report. Submit `jobDescription`, and either `selfDescription` or a PDF file in the multipart `resume` field. |
| `GET` | `/api/interview/` | Authenticated | List the current user's recent reports. |
| `GET` | `/api/interview/report/:interviewId` | Authenticated | Get a report by ID. |
| `POST` | `/api/interview/resume/pdf/:interviewReportId` | Authenticated | Generate and download a report-specific resume PDF. |

The resume upload is limited to 3 MB. The report-generation endpoint requires a job description and at least one of a resume or self-description.

## Available scripts

Run these commands from their respective package directories.

**Backend (`backend/`):**

| Command | Description |
| --- | --- |
| `npm run dev` | Start the backend with Nodemon. |
| `npm test` | A test script is present as a placeholder; no backend test suite is configured yet. |

**Frontend (`frontend/`):**

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server. |
| `npm run build` | Create a production build in `frontend/dist/`. |
| `npm run preview` | Preview the production build locally. |
| `npm run lint` | Run ESLint. |
