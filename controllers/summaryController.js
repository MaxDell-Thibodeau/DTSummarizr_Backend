const { fetchS3File } = require("../utils/awsS3Utils");
const { generateStructuredSummary, validateSummaryQuality } = require("../utils/summarizer");

const generateSummary = async (req, res) => {
    try {
        const { 
            jobName, 
            length = "regular", 
            complexity = "regular", 
            format = "bullet",
            includeTimestamps = false,
            extractSentiment = false 
        } = req.body;

        if (!jobName) {
            return res.status(400).json({ error: "Job name is required" });
        }

        console.log(`🔄 Processing summary request: ${jobName} (${length}, ${complexity}, ${format})`);

        // Fetch transcription from S3
        const key = `${jobName}.json`;
        const transcriptData = await fetchS3File(process.env.S3_BUCKET_NAME, key);

        if (!transcriptData || typeof transcriptData !== 'object') {
            return res.status(400).json({ error: "Invalid transcription data" });
        }

        // Extract the transcription text
        const transcriptsArray = transcriptData.results?.transcripts;
        if (!transcriptsArray || transcriptsArray.length === 0) {
            return res.status(400).json({ error: "No transcription text found" });
        }

        const transcript = transcriptsArray[0]?.transcript?.trim();
        if (!transcript) {
            return res.status(400).json({ error: "Empty transcription data" });
        }

        console.log(`📝 Transcript length: ${transcript.length} characters`);

        // Generate enhanced summary with options
        const summaryOptions = {
            length,
            complexity,
            format,
            includeTimestamps,
            extractSentiment
        };

        const structuredSummary = await generateStructuredSummary(transcript, summaryOptions);

        // Validate summary quality
        const qualityCheck = validateSummaryQuality(structuredSummary.summary, transcript.length);
        
        // Log quality metrics
        console.log(`✅ Summary generated: ${structuredSummary.metadata.summaryWordCount} words`);
        console.log(`📊 Compression ratio: ${qualityCheck.compressionRatio.toFixed(2)}`);
        console.log(`🎯 Quality: ${qualityCheck.quality}`);

        // Format response for frontend compatibility
        const response = {
            summary: {
                summary: structuredSummary.summary, // Keep for backward compatibility
                text: structuredSummary.summary
            },
            technicalTerms: structuredSummary.technicalTerms || [],
            sentiment: structuredSummary.sentiment,
            metadata: {
                ...structuredSummary.metadata,
                qualityCheck
            }
        };

        res.status(200).json(response);

    } catch (error) {
        console.error("❌ Summarization Error:", error);
        
        // Provide more specific error messages
        if (error.message.includes("OpenAI")) {
            return res.status(503).json({ 
                error: "AI service temporarily unavailable. Please try again." 
            });
        }
        
        if (error.message.includes("transcript")) {
            return res.status(400).json({ 
                error: "Invalid transcript format. Please check the transcription data." 
            });
        }

        res.status(500).json({ 
            error: "Failed to generate summary",
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
};

module.exports = { generateSummary };
