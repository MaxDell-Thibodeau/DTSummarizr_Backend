import { describe, it, expect, beforeAll, vi } from 'vitest';
import { 
  generateStructuredSummary,
  extractTechnicalTerms,
  validateSummaryQuality,
  analyzeSentiment
} from '../utils/summarizer.js';

// Mock OpenAI responses for testing
vi.mock('@langchain/openai', () => ({
  ChatOpenAI: vi.fn().mockImplementation(() => ({
    invoke: vi.fn().mockResolvedValue({
      content: `**Main Summary**
**Technical Discussion:**
• The team discussed **API development** and **microservices architecture**
• Database optimization strategies were covered extensively
  ◦ **MongoDB** implementation for document storage
  ◦ **JWT tokens** for secure authentication
• Performance metrics showed **99.9% uptime** with response times under **200ms**

**Implementation Details:**
• **REST API** design patterns were analyzed
• **Microservices** deployment strategies discussed
  ◦ Container orchestration with **Docker**
  ◦ Load balancing configurations

**Technical Terms & Definitions**
• **API:** Application Programming Interface for software communication
• **JWT:** JSON Web Token for secure authentication
• **MongoDB:** Document-oriented NoSQL database system
• **Microservices:** Architectural approach using small, independent services`
    })
  }))
}));

describe('Enhanced Summarization Engine', () => {
  const sampleTranscript = `
    This is a comprehensive technical discussion about modern API development practices. 
    Our team covered REST API design patterns, microservices architecture implementation, 
    and database optimization strategies. We discussed using MongoDB for document storage 
    and implementing JWT tokens for authentication. Performance metrics showed 99.9% uptime 
    with response times consistently under 200ms. The team also covered Docker containerization, 
    load balancing configurations, and CI/CD pipeline optimization. Security considerations 
    included OAuth 2.0 implementation and rate limiting strategies.
  `;

  describe('generateStructuredSummary', () => {
    it('should generate a basic bullet-point summary', async () => {
      const result = await generateStructuredSummary(sampleTranscript, {
        length: 'regular',
        complexity: 'regular',
        format: 'bullet'
      });

      expect(result).toHaveProperty('summary');
      expect(result).toHaveProperty('technicalTerms');
      expect(result).toHaveProperty('metadata');
      expect(result.summary).toContain('**');
      expect(result.summary).toContain('•');
      expect(result.metadata.format).toBe('bullet');
    });

    it('should handle different summary lengths', async () => {
      const conciseResult = await generateStructuredSummary(sampleTranscript, {
        length: 'concise',
        complexity: 'regular',
        format: 'bullet'
      });

      const detailedResult = await generateStructuredSummary(sampleTranscript, {
        length: 'detailed',
        complexity: 'regular',
        format: 'bullet'
      });

      expect(conciseResult.metadata.length).toBe('concise');
      expect(detailedResult.metadata.length).toBe('detailed');
      expect(conciseResult.summary).toBeDefined();
      expect(detailedResult.summary).toBeDefined();
    });

    it('should handle different complexity levels', async () => {
      const simplifiedResult = await generateStructuredSummary(sampleTranscript, {
        length: 'regular',
        complexity: 'simplified',
        format: 'bullet'
      });

      const technicalResult = await generateStructuredSummary(sampleTranscript, {
        length: 'regular',
        complexity: 'technical',
        format: 'bullet'
      });

      expect(simplifiedResult.metadata.complexity).toBe('simplified');
      expect(technicalResult.metadata.complexity).toBe('technical');
    });

    it('should handle different output formats', async () => {
      const bulletResult = await generateStructuredSummary(sampleTranscript, {
        length: 'regular',
        complexity: 'regular',
        format: 'bullet'
      });

      const paragraphResult = await generateStructuredSummary(sampleTranscript, {
        length: 'regular',
        complexity: 'regular',
        format: 'paragraph'
      });

      expect(bulletResult.metadata.format).toBe('bullet');
      expect(paragraphResult.metadata.format).toBe('paragraph');
      expect(bulletResult.summary).toContain('•');
    });

    it('should include metadata with word counts', async () => {
      const result = await generateStructuredSummary(sampleTranscript, {
        length: 'regular',
        complexity: 'regular',
        format: 'bullet'
      });

      expect(result.metadata).toHaveProperty('wordCount');
      expect(result.metadata).toHaveProperty('summaryWordCount');
      expect(result.metadata).toHaveProperty('processingTime');
      expect(result.metadata.wordCount).toBeGreaterThan(0);
      expect(typeof result.metadata.summaryWordCount).toBe('number');
    });

    it('should handle invalid input gracefully', async () => {
      await expect(
        generateStructuredSummary('', { length: 'regular', complexity: 'regular', format: 'bullet' })
      ).rejects.toThrow('Invalid transcript input');

      await expect(
        generateStructuredSummary(null, { length: 'regular', complexity: 'regular', format: 'bullet' })
      ).rejects.toThrow('Invalid transcript input');
    });
  });

  describe('extractTechnicalTerms', () => {
    const mockSummaryWithTerms = `
**Main Summary**
Some content here.

**Technical Terms & Definitions**
• **API:** Application Programming Interface for software communication
• **JWT:** JSON Web Token for secure authentication
• **MongoDB:** Document-oriented NoSQL database system
    `;

    it('should extract technical terms correctly', () => {
      const terms = extractTechnicalTerms(mockSummaryWithTerms);
      
      expect(terms).toHaveLength(3);
      expect(terms[0]).toEqual({
        term: 'API',
        definition: 'Application Programming Interface for software communication'
      });
      expect(terms[1]).toEqual({
        term: 'JWT',
        definition: 'JSON Web Token for secure authentication'
      });
    });

    it('should handle summaries without technical terms', () => {
      const summaryWithoutTerms = '**Main Summary**\n• Some regular content\n• No technical terms here';
      const terms = extractTechnicalTerms(summaryWithoutTerms);
      
      expect(terms).toHaveLength(0);
    });

    it('should handle malformed technical terms gracefully', () => {
      const malformedSummary = `
**Technical Terms & Definitions**
• Malformed term without definition
• **Valid Term:** With proper definition
      `;
      const terms = extractTechnicalTerms(malformedSummary);
      
      expect(terms).toHaveLength(1);
      expect(terms[0].term).toBe('Valid Term');
    });
  });

  describe('validateSummaryQuality', () => {
    it('should validate good quality summaries', () => {
      const goodSummary = '**Summary**\n• Well formatted summary\n• Multiple bullet points\n• Proper structure';
      const originalLength = 1000;

      const validation = validateSummaryQuality(goodSummary, originalLength);

      expect(validation.isValid).toBe(true);
      expect(validation.quality).toBe('good');
      expect(validation.compressionRatio).toBeLessThan(0.8);
    });

    it('should identify quality issues', () => {
      const shortSummary = 'Too short';
      const originalLength = 1000;

      const validation = validateSummaryQuality(shortSummary, originalLength);

      expect(validation.isValid).toBe(false);
      expect(validation.issues).toContain('Summary appears too short');
      expect(validation.quality).toBe('needs_improvement');
    });

    it('should calculate compression ratio correctly', () => {
      const summary = 'A summary of 200 characters'.repeat(5); // ~100 chars
      const originalLength = 1000;

      const validation = validateSummaryQuality(summary, originalLength);

      expect(validation.compressionRatio).toBeCloseTo(0.1, 1);
    });

    it('should detect poor compression ratios', () => {
      const longSummary = 'A very long summary that is almost as long as the original'.repeat(20);
      const originalLength = 1000;

      const validation = validateSummaryQuality(longSummary, originalLength);

      expect(validation.issues).toContain('Summary may not be sufficiently compressed');
    });
  });

  describe('Error Handling', () => {
    it('should handle OpenAI API errors gracefully', async () => {
      // Mock a failed OpenAI response
      vi.mocked(require('@langchain/openai').ChatOpenAI).mockImplementationOnce(() => ({
        invoke: vi.fn().mockRejectedValue(new Error('OpenAI API Error'))
      }));

      await expect(
        generateStructuredSummary(sampleTranscript, {
          length: 'regular',
          complexity: 'regular',
          format: 'bullet'
        })
      ).rejects.toThrow('Failed to generate structured summary');
    });

    it('should handle empty OpenAI responses', async () => {
      // Mock an empty OpenAI response
      vi.mocked(require('@langchain/openai').ChatOpenAI).mockImplementationOnce(() => ({
        invoke: vi.fn().mockResolvedValue({ content: null })
      }));

      await expect(
        generateStructuredSummary(sampleTranscript, {
          length: 'regular',
          complexity: 'regular',
          format: 'bullet'
        })
      ).rejects.toThrow('Invalid OpenAI response');
    });
  });

  describe('Performance Tests', () => {
    it('should process summaries within reasonable time', async () => {
      const startTime = Date.now();
      
      await generateStructuredSummary(sampleTranscript, {
        length: 'regular',
        complexity: 'regular',
        format: 'bullet'
      });

      const processingTime = Date.now() - startTime;
      expect(processingTime).toBeLessThan(5001); // Should complete within 5 seconds
    });

    it('should handle long transcripts efficiently', async () => {
      const longTranscript = sampleTranscript.repeat(50); // Create a very long transcript
      
      const result = await generateStructuredSummary(longTranscript, {
        length: 'regular',
        complexity: 'regular',
        format: 'bullet'
      });

      expect(result.summary).toBeDefined();
      expect(result.metadata.wordCount).toBeGreaterThan(1000);
    });
  });
});

describe('Integration Tests', () => {
  it('should work end-to-end with realistic data', async () => {
    const realisticTranscript = `
      Welcome everyone to today's technical standup meeting. I'm Sarah, the lead developer, 
      and we'll be discussing our progress on the new API gateway implementation. 
      
      First, let's talk about the authentication service. We've successfully implemented 
      JWT token validation with a 15-minute expiration time. The OAuth 2.0 integration 
      with Google and GitHub is now complete and tested. We're seeing a 99.7% success 
      rate on authentication requests.
      
      Moving on to the database layer, we've migrated from MySQL to MongoDB for better 
      scalability. The document-based approach is working well for our user profile data. 
      We've implemented proper indexing on frequently queried fields, which has reduced 
      our average query time from 250ms to 45ms.
      
      For the API endpoints, we've completed the REST API design following OpenAPI 3.0 
      specifications. All endpoints now return consistent JSON responses with proper HTTP 
      status codes. We've also implemented rate limiting at 100 requests per minute per user.
      
      The containerization effort is progressing well. All microservices are now running 
      in Docker containers with Kubernetes orchestration. We've set up proper health checks 
      and auto-scaling based on CPU and memory usage.
      
      Performance metrics show we're maintaining 99.9% uptime with average response times 
      under 200ms. The new caching layer using Redis has improved our cache hit rate to 85%.
      
      For next week, we'll focus on implementing the notification service using WebSockets 
      and setting up the CI/CD pipeline with automated testing and deployment.
    `;

    const result = await generateStructuredSummary(realisticTranscript, {
      length: 'detailed',
      complexity: 'technical',
      format: 'bullet',
      extractSentiment: false
    });

    // Verify structure
    expect(result.summary).toContain('**');
    expect(result.summary).toContain('•');
    expect(result.technicalTerms.length).toBeGreaterThan(0);
    
    // Verify metadata
    expect(result.metadata.wordCount).toBeGreaterThan(200);
    expect(result.metadata.summaryWordCount).toBeGreaterThan(0);
    expect(result.metadata.length).toBe('detailed');
    expect(result.metadata.complexity).toBe('technical');
    expect(result.metadata.format).toBe('bullet');

    // Verify technical terms extraction
    const termNames = result.technicalTerms.map(term => term.term);
    expect(termNames.some(name => name.includes('JWT') || name.includes('API'))).toBe(true);
  });
}); 