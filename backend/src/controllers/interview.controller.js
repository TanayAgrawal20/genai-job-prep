const mongoose = require("mongoose")
const pdfParse = require("pdf-parse")
const { generateInterviewReport, generateResumePdf } = require("../services/ai.service")
const interviewReportModel = require("../models/interviewReport.model")


/**
 * @description Controller to generate interview report based on user self description, resume and job description.
 */
async function generateInterViewReportController(req, res) {

    const { selfDescription, jobDescription } = req.body
    let resume = ""

    if (!jobDescription || (!req.file && !selfDescription)) {
        return res.status(400).json({
            message: "Please provide a job description and either a resume or self-description."
        })
    }

    if (req.file) {
        const isPdfMagic = req.file.buffer && req.file.buffer.subarray(0, 5).toString("ascii") === "%PDF-"
        if (!isPdfMagic) {
            return res.status(400).json({
                message: "Please upload a valid PDF file."
            })
        }
        try {
            const parser = new pdfParse.PDFParse(Uint8Array.from(req.file.buffer))
            const parsed = await parser.getText()
            resume = parsed.text || ""
        } catch (pdfError) {
            console.error("PDF parse error:", pdfError)
            return res.status(400).json({
                message: "Unable to read the uploaded PDF file. Please ensure it is a valid, unencrypted PDF."
            })
        }
    }

    let interViewReportByAi;
    try {
        interViewReportByAi = await generateInterviewReport({
            resume,
            selfDescription,
            jobDescription
        })
    } catch (error) {
        console.error("AI generateInterviewReport error:", error);
        const aiStatus = Number(error.status || error.code);
        if (aiStatus === 401 || aiStatus === 403) {
            return res.status(502).json({
                message: "AI service authentication failed. Please configure a valid GOOGLE_GENAI_API_KEY on the backend server."
            });
        }
        return res.status(aiStatus >= 400 && aiStatus < 600 ? aiStatus : 500).json({
            message: error.message || "Failed to generate interview report from AI service."
        });
    }

    const interviewReport = await interviewReportModel.create({
        user: req.user.id,
        resume,
        selfDescription,
        jobDescription,
        ...interViewReportByAi
    })

    res.status(201).json({
        message: "Interview report generated successfully.",
        interviewReport
    })

}

/**
 * @description Controller to get interview report by interviewId.
 */
async function getInterviewReportByIdController(req, res) {

    const { interviewId } = req.params

    if (!mongoose.Types.ObjectId.isValid(interviewId)) {
        return res.status(400).json({
            message: "Invalid interview report ID."
        })
    }

    const interviewReport = await interviewReportModel.findOne({ _id: interviewId, user: req.user.id })

    if (!interviewReport) {
        return res.status(404).json({
            message: "Interview report not found."
        })
    }

    res.status(200).json({
        message: "Interview report fetched successfully.",
        interviewReport
    })
}


/** 
 * @description Controller to get all interview reports of logged in user.
 */
async function getAllInterviewReportsController(req, res) {
    const interviewReports = await interviewReportModel.find({ user: req.user.id }).sort({ createdAt: -1 }).select("-resume -selfDescription -jobDescription -__v -technicalQuestions -behavioralQuestions -skillGaps -preparationPlan")

    res.status(200).json({
        message: "Interview reports fetched successfully.",
        interviewReports
    })
}


/**
 * @description Controller to generate resume PDF based on user self description, resume and job description.
 */
async function generateResumePdfController(req, res) {
    const { interviewReportId } = req.params

    if (!mongoose.Types.ObjectId.isValid(interviewReportId)) {
        return res.status(400).json({
            message: "Invalid interview report ID."
        })
    }

    const interviewReport = await interviewReportModel.findOne({
        _id: interviewReportId,
        user: req.user.id
    })

    if (!interviewReport) {
        return res.status(404).json({
            message: "Interview report not found."
        })
    }

    const { resume, jobDescription, selfDescription } = interviewReport

    let pdfBuffer;
    try {
        pdfBuffer = await generateResumePdf({ resume, jobDescription, selfDescription })
    } catch (error) {
        console.error("AI generateResumePdf error:", error);
        const aiStatus = Number(error.status || error.code);
        if (aiStatus === 401 || aiStatus === 403) {
            return res.status(502).json({
                message: "AI service authentication failed. Please configure a valid GOOGLE_GENAI_API_KEY on the backend server."
            });
        }
        return res.status(aiStatus >= 400 && aiStatus < 600 ? aiStatus : 500).json({
            message: error.message || "Failed to generate resume PDF."
        });
    }

    res.set({
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename=resume_${interviewReportId}.pdf`
    })

    res.send(pdfBuffer)
}

module.exports = { generateInterViewReportController, getInterviewReportByIdController, getAllInterviewReportsController, generateResumePdfController }