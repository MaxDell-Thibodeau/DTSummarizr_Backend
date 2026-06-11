const { ChatOpenAI } = require("@langchain/openai");
const { PromptTemplate } = require("@langchain/core/prompts");
const { LLMChain } = require("langchain/chains");
const { RecursiveCharacterTextSplitter } = require("langchain/text_splitter");

/**
 * ✅ Initialize OpenAI Model with Optimized Settings
 */
const model = new ChatOpenAI({
    modelName: "gpt-4o-mini", // More cost-effective and faster
    temperature: 0.2, // Lower temperature for more consistent outputs
    maxTokens: 4000, // Ensure we have enough tokens for comprehensive summaries
    openAIApiKey: process.env.OPENAI_API_KEY
});

/**
 * ✅ Enhanced Prompts for Different Summary Types
 */
const summaryPrompts = {
    bullet: new PromptTemplate({
        inputVariables: ["transcript", "length", "complexity"],
        template: `
You are an expert content summarizer. Create a well-structured bullet-point summary of the following transcript.

**Instructions:**
- Length: {length} (concise=3-5 main points, regular=5-8 points, detailed=8-12 points)
- Complexity: {complexity} (simplified=avoid jargon, regular=balanced, technical=include technical details)
- Use **bold text** for main section headers
- Use • for primary bullet points
- Use ◦ for sub-bullets with proper indentation
- Extract and define technical terms separately

**Output Format:**
**Main Summary**
**[Section 1 Name]:**
• Key point 1
  ◦ Sub-detail 1
  ◦ Sub-detail 2
• Key point 2

**[Section 2 Name]:**
• Key point 3
• Key point 4

**Technical Terms & Definitions**
• **Term 1:** Clear, simple definition
• **Term 2:** Clear, simple definition

**Transcript:**
{transcript}
`
    }),
    
    paragraph: new PromptTemplate({
        inputVariables: ["transcript", "length", "complexity"],
        template: `
Create a {length} paragraph summary of the following transcript with {complexity} language complexity.

Focus on:
- Main themes and key points
- Important conclusions or decisions
- Action items or next steps
- Relevant technical concepts (if applicable)

Keep the tone professional and clear. If there are technical terms, briefly explain them in context.

**Transcript:**
{transcript}
`
    }),
    
    structured: new PromptTemplate({
        inputVariables: ["transcript", "length", "complexity"],
        template: `
Create a structured summary with the following sections:

**OVERVIEW:** Brief 2-3 sentence summary of the main topic
**KEY POINTS:** {length} most important points discussed
**TECHNICAL DETAILS:** Important technical information (if any)
**ACTION ITEMS:** Next steps or decisions made
**DEFINITIONS:** Key terms and their explanations

Adjust language complexity to be {complexity}.

**Transcript:**
{transcript}
`
    })
};

/**
 * ✅ Text Splitter for Long Transcripts
 */
const textSplitter = new RecursiveCharacterTextSplitter({
    chunkSize: 4000,
    chunkOverlap: 200,
    separators: ["\n\n", "\n", ". ", ", ", " "]
});

/**
 * ✅ Enhanced AI Summarization Function
 */
async function generateStructuredSummary(transcript, options = {}) {
    try {
        console.log("📡 Processing transcript with enhanced OpenAI summarization...");

        // Validate input
        if (!transcript || typeof transcript !== "string" || transcript.trim() === "") {
            throw new Error("Invalid transcript input");
        }

        // Set default options
        const {
            length = "regular", // concise, regular, detailed
            complexity = "regular", // simplified, regular, technical
            format = "bullet", // bullet, paragraph, structured
            includeTimestamps = false,
            extractSentiment = false
        } = options;

        console.log(`🔹 Generating ${format} summary (${length}, ${complexity})...`);

        // Handle long transcripts by splitting
        let summaryText;
        if (transcript.length > 8000) {
            console.log("📝 Long transcript detected, using chunked processing...");
            summaryText = await processLongTranscript(transcript, { length, complexity, format });
        } else {
            summaryText = await processSingleTranscript(transcript, { length, complexity, format });
        }

        // Extract technical terms and definitions
        const technicalTerms = extractTechnicalTerms(summaryText);
        
        // Optional sentiment analysis
        let sentiment = null;
        if (extractSentiment) {
            sentiment = await analyzeSentiment(transcript);
        }

        return {
            summary: summaryText,
            technicalTerms,
            sentiment,
            metadata: {
                length,
                complexity,
                format,
                wordCount: transcript.split(' ').length,
                summaryWordCount: typeof summaryText === 'string' ? summaryText.split(' ').length : 0,
                processingTime: Date.now()
            }
        };

    } catch (error) {
        console.error("❌ AI Summarization Error:", error.message);
        throw new Error(`Failed to generate structured summary: ${error.message}`);
    }
}

/**
 * ✅ Process Single Transcript
 */
async function processSingleTranscript(transcript, options) {
    const { length, complexity, format } = options;
    const prompt = summaryPrompts[format] || summaryPrompts.bullet;
    
    const formattedPrompt = await prompt.format({ 
        transcript, 
        length, 
        complexity 
    });
    
    const response = await model.invoke([{ 
        role: "user", 
        content: formattedPrompt 
    }]);

    if (!response || !response.content) {
        throw new Error("Invalid OpenAI response");
    }

    // Ensure content is treated as string
    return typeof response.content === 'string' ? response.content : String(response.content);
}

/**
 * ✅ Process Long Transcript with Chunking
 */
async function processLongTranscript(transcript, options) {
    const chunks = await textSplitter.splitText(transcript);
    console.log(`📄 Split transcript into ${chunks.length} chunks`);
    
    // Summarize each chunk
    const chunkSummaries = await Promise.all(
        chunks.map(async (chunk, index) => {
            console.log(`Processing chunk ${index + 1}/${chunks.length}...`);
            return await processSingleTranscript(chunk, {
                ...options,
                length: "concise" // Use concise for individual chunks
            });
        })
    );
    
    // Combine chunk summaries
    const combinedSummary = chunkSummaries.join("\n\n");
    
    // Create final summary from combined chunks
    return await processSingleTranscript(combinedSummary, {
        ...options,
        length: options.length // Use original length for final summary
    });
}

/**
 * ✅ Extract Technical Terms and Definitions
 */
function extractTechnicalTerms(summaryText) {
    const terms = [];
    const lines = summaryText.split('\n');
    
    let inTechnicalSection = false;
    
    for (const line of lines) {
        const trimmed = line.trim();
        
        // Check if we're in the technical terms section
        if (trimmed.toLowerCase().includes('technical terms') || 
            trimmed.toLowerCase().includes('definitions')) {
            inTechnicalSection = true;
            continue;
        }
        
        // Extract terms from technical section
        if (inTechnicalSection && trimmed.startsWith('•')) {
            const match = trimmed.match(/• \*\*(.*?)\*\*:\s*(.*)/);
            if (match) {
                terms.push({
                    term: match[1].trim(),
                    definition: match[2].trim()
                });
            }
        }
        
        // Stop if we hit another section
        if (inTechnicalSection && trimmed.startsWith('**') && 
            !trimmed.toLowerCase().includes('technical') && 
            !trimmed.toLowerCase().includes('definition')) {
            break;
        }
    }
    
    return terms;
}

/**
 * ✅ Analyze Sentiment
 */
async function analyzeSentiment(transcript) {
    try {
        const sentimentPrompt = new PromptTemplate({
            inputVariables: ["transcript"],
            template: `
Analyze the sentiment and tone of this transcript. Provide:
1. Overall sentiment (positive, negative, neutral)
2. Confidence level (high, medium, low)
3. Key emotional indicators
4. Tone characteristics (formal, casual, technical, etc.)

**Transcript:**
{transcript}

**Response format:**
Sentiment: [positive/negative/neutral]
Confidence: [high/medium/low]
Indicators: [brief description]
Tone: [description]
`
        });
        
        const formattedPrompt = await sentimentPrompt.format({ transcript });
        const response = await model.invoke([{ role: "user", content: formattedPrompt }]);
        
        return response.content;
    } catch (error) {
        console.error("❌ Sentiment analysis error:", error);
        return null;
    }
}

/**
 * ✅ Validate Summary Quality
 */
function validateSummaryQuality(summary, originalLength) {
    const issues = [];
    
    // Check if summary is too short
    if (summary.length < 100) {
        issues.push("Summary appears too short");
    }
    
    // Check if summary is too long relative to original
    const compressionRatio = summary.length / originalLength;
    if (compressionRatio > 0.8) {
        issues.push("Summary may not be sufficiently compressed");
    }
    
    // Check for proper formatting
    if (!summary.includes('**') && !summary.includes('•')) {
        issues.push("Summary may lack proper formatting");
    }
    
    return {
        isValid: issues.length === 0,
        issues,
        compressionRatio,
        quality: issues.length === 0 ? "good" : "needs_improvement"
    };
}

module.exports = { 
    generateStructuredSummary,
    extractTechnicalTerms,
    analyzeSentiment,
    validateSummaryQuality
};
