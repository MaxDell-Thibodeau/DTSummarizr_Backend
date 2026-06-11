import { describe, it, expect, vi, beforeEach } from 'vitest';
import { generateSummary } from '../controllers/summaryController.js';

// Mock dependencies
vi.mock('../utils/awsS3Utils.js', () => ({
  fetchS3File: vi.fn()
}));

vi.mock('../utils/summarizer.js', () => ({
  generateStructuredSummary: vi.fn(),
  validateSummaryQuality: vi.fn()
}));

describe('Summary Controller', () => {
  let mockReq, mockRes;

  beforeEach(async () => {
    // Reset mocks
    vi.clearAllMocks();
    
    // Import mocked functions
    const { fetchS3File } = await import('../utils/awsS3Utils.js');
    const { generateStructuredSummary, validateSummaryQuality } = await import('../utils/summarizer.js');

    // Mock request and response objects
    mockReq = {
      body: {
        jobName: 'transcription-1234567890',
        length: 'regular',
        complexity: 'regular',
        format: 'bullet'
      }
    };

    mockRes = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis()
    };

    // Set up default mock implementations
    fetchS3File.mockResolvedValue({
      results: {
        transcripts: [{
          transcript: 'This is a sample transcript about API development and microservices architecture.'
        }]
      }
    });

    generateStructuredSummary.mockResolvedValue({
      summary: '**API Development Summary**\n• Sample summary content\n• Technical discussion points',
      technicalTerms: [
        { term: 'API', definition: 'Application Programming Interface' }
      ],
      sentiment: null,
      metadata: {
        length: 'regular',
        complexity: 'regular',
        format: 'bullet',
        wordCount: 100,
        summaryWordCount: 50,
        processingTime: Date.now()
      }
    });

    validateSummaryQuality.mockReturnValue({
      isValid: true,
      issues: [],
      compressionRatio: 0.5,
      quality: 'good'
    });
  });

  describe('generateSummary', () => {
    it('should generate summary successfully with default options', async () => {
      await generateSummary(mockReq, mockRes);

      expect(fetchS3File).toHaveBeenCalledWith(
        process.env.S3_BUCKET_NAME,
        'transcription-1234567890.json'
      );
      
      expect(generateStructuredSummary).toHaveBeenCalledWith(
        'This is a sample transcript about API development and microservices architecture.',
        {
          length: 'regular',
          complexity: 'regular',
          format: 'bullet',
          includeTimestamps: false,
          extractSentiment: false
        }
      );

      expect(mockRes.status).toHaveBeenCalledWith(200);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          summary: expect.objectContaining({
            summary: expect.any(String),
            text: expect.any(String)
          }),
          technicalTerms: expect.any(Array),
          metadata: expect.objectContaining({
            qualityCheck: expect.any(Object)
          })
        })
      );
    });

    it('should handle custom summarization options', async () => {
      mockReq.body = {
        jobName: 'transcription-1234567890',
        length: 'detailed',
        complexity: 'technical',
        format: 'structured',
        extractSentiment: true,
        includeTimestamps: true
      };

      await generateSummary(mockReq, mockRes);

      expect(generateStructuredSummary).toHaveBeenCalledWith(
        expect.any(String),
        {
          length: 'detailed',
          complexity: 'technical',
          format: 'structured',
          includeTimestamps: true,
          extractSentiment: true
        }
      );
    });

    it('should return 400 error when jobName is missing', async () => {
      mockReq.body = { length: 'regular' }; // Missing jobName

      await generateSummary(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Job name is required'
      });
    });

    it('should return 400 error when transcription data is invalid', async () => {
      fetchS3File.mockResolvedValue(null);

      await generateSummary(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Invalid transcription data'
      });
    });

    it('should return 400 error when no transcription text found', async () => {
      fetchS3File.mockResolvedValue({
        results: { transcripts: [] }
      });

      await generateSummary(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'No transcription text found'
      });
    });

    it('should return 400 error when transcription text is empty', async () => {
      fetchS3File.mockResolvedValue({
        results: {
          transcripts: [{ transcript: '   ' }] // Empty/whitespace only
        }
      });

      await generateSummary(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Empty transcription data'
      });
    });

    it('should handle OpenAI service errors', async () => {
      generateStructuredSummary.mockRejectedValue(new Error('OpenAI API Error'));

      await generateSummary(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(503);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'AI service temporarily unavailable. Please try again.'
      });
    });

    it('should handle transcript processing errors', async () => {
      generateStructuredSummary.mockRejectedValue(new Error('Invalid transcript format'));

      await generateSummary(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Invalid transcript format. Please check the transcription data.'
      });
    });

    it('should handle general errors', async () => {
      fetchS3File.mockRejectedValue(new Error('S3 connection failed'));

      await generateSummary(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Failed to generate summary',
        details: undefined // Should not include details in production
      });
    });

    it('should include error details in development mode', async () => {
      const originalEnv = process.env.NODE_ENV;
      process.env.NODE_ENV = 'development';

      fetchS3File.mockRejectedValue(new Error('S3 connection failed'));

      await generateSummary(mockReq, mockRes);

      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Failed to generate summary',
        details: 'S3 connection failed'
      });

      process.env.NODE_ENV = originalEnv;
    });

    it('should validate summary quality and include metrics', async () => {
      const qualityCheckResult = {
        isValid: true,
        issues: [],
        compressionRatio: 0.3,
        quality: 'excellent'
      };

      validateSummaryQuality.mockReturnValue(qualityCheckResult);

      await generateSummary(mockReq, mockRes);

      expect(validateSummaryQuality).toHaveBeenCalledWith(
        expect.any(String),
        expect.any(Number)
      );

      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            qualityCheck: qualityCheckResult
          })
        })
      );
    });

    it('should handle sentiment analysis when requested', async () => {
      mockReq.body.extractSentiment = true;
      
      generateStructuredSummary.mockResolvedValue({
        summary: 'Sample summary',
        technicalTerms: [],
        sentiment: 'Sentiment: positive\nConfidence: high',
        metadata: {
          length: 'regular',
          complexity: 'regular',
          format: 'bullet',
          wordCount: 100,
          summaryWordCount: 50
        }
      });

      await generateSummary(mockReq, mockRes);

      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          sentiment: 'Sentiment: positive\nConfidence: high'
        })
      );
    });

    it('should handle technical terms correctly', async () => {
      const technicalTerms = [
        { term: 'REST API', definition: 'Representational State Transfer API' },
        { term: 'JWT', definition: 'JSON Web Token for authentication' }
      ];

      generateStructuredSummary.mockResolvedValue({
        summary: 'Sample summary',
        technicalTerms,
        sentiment: null,
        metadata: {
          length: 'regular',
          complexity: 'regular',
          format: 'bullet',
          wordCount: 100,
          summaryWordCount: 50
        }
      });

      await generateSummary(mockReq, mockRes);

      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          technicalTerms
        })
      );
    });
  });
}); 