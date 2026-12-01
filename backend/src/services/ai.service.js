const { GoogleGenAI } = require("@google/genai")
const { z } = require("zod")
const PDFDocument = require("pdfkit")

const ai = new GoogleGenAI({
    apiKey: process.env.GOOGLE_GENAI_API_KEY
})

const sleep = (ms) =>
    new Promise(resolve => setTimeout(resolve, ms));

const CANDIDATE_MODELS = [
    "gemini-3.6-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash"
];

async function generateWithRetry(request, maxRetries = 2) {
    const modelsToTry = request.model ? [request.model, ...CANDIDATE_MODELS.filter(m => m !== request.model)] : CANDIDATE_MODELS;

    let lastError = null;
    for (const model of modelsToTry) {
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
            try {
                return await ai.models.generateContent({
                    ...request,
                    model
                });
            } catch (error) {
                lastError = error;
                const status = Number(error.status || error.code);

                // If error is 503 (high demand) or 404/429, retry or fall back to next model
                if (![429, 500, 502, 503, 504].includes(status) && status !== 404) {
                    throw error;
                }

                if (attempt < maxRetries) {
                    const delay = 500 * (2 ** attempt);
                    console.log(`Gemini ${model} returned ${status}, retrying in ${delay}ms...`);
                    await sleep(delay);
                } else {
                    console.log(`Gemini ${model} failed after retries, falling back to next available model...`);
                }
            }
        }
    }

    throw lastError;
}


const interviewReportSchema = z.object({
    matchScore: z.number().describe("A score between 0 and 100 indicating how well the candidate's profile matches the job describe"),
    technicalQuestions: z.array(z.object({
        question: z.string().describe("The technical question can be asked in the interview"),
        intention: z.string().describe("The intention of interviewer behind asking this question"),
        answer: z.string().describe("How to answer this question, what points to cover, what approach to take etc.")
    })).describe("Technical questions that can be asked in the interview along with their intention and how to answer them"),
    behavioralQuestions: z.array(z.object({
        question: z.string().describe("The technical question can be asked in the interview"),
        intention: z.string().describe("The intention of interviewer behind asking this question"),
        answer: z.string().describe("How to answer this question, what points to cover, what approach to take etc.")
    })).describe("Behavioral questions that can be asked in the interview along with their intention and how to answer them"),
    skillGaps: z.array(z.object({
        skill: z.string().describe("The skill which the candidate is lacking"),
        severity: z.enum([ "low", "medium", "high" ]).describe("The severity of this skill gap, i.e. how important is this skill for the job and how much it can impact the candidate's chances")
    })).describe("List of skill gaps in the candidate's profile along with their severity"),
    preparationPlan: z.array(z.object({
        day: z.number().describe("The day number in the preparation plan, starting from 1"),
        focus: z.string().describe("The main focus of this day in the preparation plan, e.g. data structures, system design, mock interviews etc."),
        tasks: z.array(z.string()).describe("List of tasks to be done on this day to follow the preparation plan, e.g. read a specific book or article, solve a set of problems, watch a video etc.")
    })).describe("A day-wise preparation plan for the candidate to follow in order to prepare for the interview effectively"),
    title: z.string().describe("The title of the job for which the interview report is generated"),
})

async function generateInterviewReport({
    resume,
    selfDescription,
    jobDescription
}) {
    const prompt = `
        Generate an interview report for a candidate.

        Resume:
        ${resume}

        Self Description:
        ${selfDescription}

        Job Description:
        ${jobDescription}

        Extract the job title from the job description.
        Return all fields according to the provided schema.
    `;

    const response = await generateWithRetry({
        model: "gemini-3.6-flash",
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: z.toJSONSchema(interviewReportSchema)
        }
    });

    if (!response.text) {
        throw new Error("Gemini returned an empty response.");
    }

    const result = JSON.parse(response.text);

    return interviewReportSchema.parse(result);
}



const resumeDataSchema = z.object({
    fullName: z.string().describe("Candidate full name, or 'Candidate Resume' if not specified in input"),
    targetRole: z.string().describe("Target job title tailored to the job description"),
    contact: z.object({
        email: z.string().optional(),
        phone: z.string().optional(),
        location: z.string().optional(),
        linkedin: z.string().optional(),
        github: z.string().optional(),
        portfolio: z.string().optional(),
    }).describe("Candidate contact details extracted from resume/self-description; omit unknown fields"),
    summary: z.string().describe("Concise 2-4 sentence ATS-friendly professional summary tailored to the job description"),
    skills: z.array(z.object({
        category: z.string().describe("Skill group name, e.g. Languages, Frontend, Backend, Tools"),
        items: z.array(z.string()).describe("List of concrete skills")
    })).describe("Categorized technical and soft skills"),
    experience: z.array(z.object({
        role: z.string(),
        company: z.string(),
        duration: z.string().optional(),
        location: z.string().optional(),
        bullets: z.array(z.string()).describe("Impact-oriented achievement bullets")
    })).describe("Work experience entries, empty array if none provided"),
    projects: z.array(z.object({
        name: z.string(),
        techStack: z.string().optional(),
        bullets: z.array(z.string())
    })).describe("Relevant projects, empty array if none"),
    education: z.array(z.object({
        degree: z.string(),
        institution: z.string(),
        year: z.string().optional(),
        details: z.string().optional()
    })).describe("Education background, empty array if none provided"),
    certifications: z.array(z.string()).optional().describe("Relevant certifications if any")
});

function buildResumePdfBuffer(data) {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({
            size: "A4",
            margin: 42,
            info: {
                Title: `${data.fullName} - ${data.targetRole}`,
                Author: data.fullName
            }
        });

        const chunks = [];
        doc.on("data", (chunk) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);

        const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
        const left = doc.page.margins.left;

        const ensureSpace = (needed = 50) => {
            if (doc.y + needed > doc.page.height - doc.page.margins.bottom) {
                doc.addPage();
            }
        };

        const drawSectionHeading = (title) => {
            ensureSpace(40);
            doc.moveDown(0.5);
            doc.font("Helvetica-Bold").fontSize(10.5).fillColor("#111827").text(title.toUpperCase(), left, doc.y);
            const lineY = doc.y + 2;
            doc.moveTo(left, lineY).lineTo(left + pageWidth, lineY).lineWidth(0.75).strokeColor("#cbd5e1").stroke();
            doc.y = lineY + 6;
        };

        const drawRowWithRightText = (leftText, rightText, leftFont = "Helvetica-Bold", leftSize = 10, leftColor = "#111827") => {
            ensureSpace(22);
            const startY = doc.y;
            if (rightText) {
                doc.font("Helvetica").fontSize(9).fillColor("#4b5563").text(rightText, left, startY, {
                    width: pageWidth,
                    align: "right"
                });
            }
            doc.font(leftFont).fontSize(leftSize).fillColor(leftColor).text(leftText, left, startY, {
                width: rightText ? pageWidth * 0.72 : pageWidth
            });
        };

        const drawBullet = (text) => {
            ensureSpace(20);
            const bulletX = left + 8;
            const textX = left + 18;
            const currentY = doc.y;
            doc.font("Helvetica").fontSize(9.5).fillColor("#374151").text("•", bulletX, currentY);
            doc.font("Helvetica").fontSize(9.5).fillColor("#1f2937").text(text, textX, currentY, {
                width: pageWidth - 18,
                lineGap: 1.5
            });
            doc.moveDown(0.15);
        };

        // Header
        doc.font("Helvetica-Bold").fontSize(19).fillColor("#0f172a").text(data.fullName || "Candidate Resume", { align: "left" });
        if (data.targetRole) {
            doc.font("Helvetica-Bold").fontSize(10.5).fillColor("#be185d").text(data.targetRole, { align: "left" });
        }

        const contactItems = [
            data.contact?.email,
            data.contact?.phone,
            data.contact?.location,
            data.contact?.linkedin,
            data.contact?.github,
            data.contact?.portfolio
        ].map(v => (v || "").trim()).filter(Boolean);

        if (contactItems.length > 0) {
            doc.moveDown(0.2);
            doc.font("Helvetica").fontSize(9).fillColor("#475569").text(contactItems.join("  |  "), {
                width: pageWidth
            });
        }

        // Summary
        if (data.summary) {
            drawSectionHeading("Professional Summary");
            doc.font("Helvetica").fontSize(9.5).fillColor("#1f2937").text(data.summary, left, doc.y, {
                width: pageWidth,
                lineGap: 2
            });
        }

        // Skills
        if (Array.isArray(data.skills) && data.skills.length > 0) {
            drawSectionHeading("Technical Skills");
            for (const group of data.skills) {
                if (!group.items || group.items.length === 0) continue;
                ensureSpace(18);
                doc.font("Helvetica-Bold").fontSize(9.5).fillColor("#111827").text(`${group.category}: `, left, doc.y, {
                    continued: true,
                    width: pageWidth
                });
                doc.font("Helvetica").fontSize(9.5).fillColor("#1f2937").text(group.items.join(", "), {
                    lineGap: 1.5
                });
                doc.moveDown(0.15);
            }
        }

        // Experience
        if (Array.isArray(data.experience) && data.experience.length > 0) {
            drawSectionHeading("Experience");
            for (const exp of data.experience) {
                const companyLine = [exp.company, exp.location].filter(Boolean).join(" — ");
                drawRowWithRightText(exp.role, exp.duration || "");
                if (companyLine) {
                    doc.font("Helvetica-Oblique").fontSize(9).fillColor("#4b5563").text(companyLine, left, doc.y);
                }
                doc.moveDown(0.2);
                for (const bullet of exp.bullets || []) {
                    drawBullet(bullet);
                }
                doc.moveDown(0.3);
            }
        }

        // Projects
        if (Array.isArray(data.projects) && data.projects.length > 0) {
            drawSectionHeading("Projects");
            for (const proj of data.projects) {
                drawRowWithRightText(proj.name, proj.techStack || "");
                doc.moveDown(0.15);
                for (const bullet of proj.bullets || []) {
                    drawBullet(bullet);
                }
                doc.moveDown(0.25);
            }
        }

        // Education
        if (Array.isArray(data.education) && data.education.length > 0) {
            drawSectionHeading("Education");
            for (const edu of data.education) {
                drawRowWithRightText(edu.degree, edu.year || "");
                const detailsLine = [edu.institution, edu.details].filter(Boolean).join(" — ");
                if (detailsLine) {
                    doc.font("Helvetica").fontSize(9).fillColor("#4b5563").text(detailsLine, left, doc.y);
                }
                doc.moveDown(0.25);
            }
        }

        // Certifications
        if (Array.isArray(data.certifications) && data.certifications.length > 0) {
            drawSectionHeading("Certifications");
            for (const cert of data.certifications) {
                drawBullet(cert);
            }
        }

        doc.end();
    });
}

async function generateResumePdf({ resume, selfDescription, jobDescription }) {
    const prompt = `Generate a tailored, ATS-friendly resume JSON object for a candidate based strictly on their real background and tailored to the target job description.
Do not invent fake companies or fake degrees. If specific contact details or name are missing from the candidate input, keep them clean/omitted or use 'Candidate' as fullName.
Highlight relevant skills, impact-oriented bullet points, and ATS keywords from the job description naturally without sounding robotic.

Candidate Resume Text:
${resume || "Not provided"}

Candidate Self Description:
${selfDescription || "Not provided"}

Target Job Description:
${jobDescription}
`;

    const response = await generateWithRetry({
        model: "gemini-3.6-flash",
        contents: prompt,
        config: {
            responseMimeType: "application/json",
            responseSchema: z.toJSONSchema(resumeDataSchema),
        }
    })

    if (!response.text) {
        throw new Error("Gemini returned an empty response.")
    }

    const resumeData = resumeDataSchema.parse(JSON.parse(response.text))

    return await buildResumePdfBuffer(resumeData)
}

module.exports = { generateInterviewReport, generateResumePdf }