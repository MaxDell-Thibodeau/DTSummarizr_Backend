import { describe, it, expect } from 'vitest';
import { 
  extractTechnicalTerms,
  validateSummaryQuality
} from '../utils/summarizer.js';

describe('Summarizer Utility Functions', () => {
  
  describe('extractTechnicalTerms', () => {
    it('should extract technical terms from a formatted summary', () => {
      const mockSummary = `
**Main Summary**
Some content here.

**Technical Terms & Definitions**
• **API:** Application Programming Interface for software communication
• **JWT:** JSON Web Token for secure authentication
• **MongoDB:** Document-oriented NoSQL database system
      `;

      const terms = extractTechnicalTerms(mockSummary);
      
      expect(terms).toHaveLength(3);
      expect(terms[0]).toEqual({
        term: 'API',
        definition: 'Application Programming Interface for software communication'
      });
      expect(terms[1]).toEqual({
        term: 'JWT',
        definition: 'JSON Web Token for secure authentication'
      });
      expect(terms[2]).toEqual({
        term: 'MongoDB',
        definition: 'Document-oriented NoSQL database system'
      });
    });

    it('should handle summaries without technical terms', () => {
      const summaryWithoutTerms = `
**Main Summary**
• Some regular content
• No technical terms here
      `;
      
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
      expect(terms[0].definition).toBe('With proper definition');
    });

    it('should handle empty input', () => {
      const terms = extractTechnicalTerms('');
      expect(terms).toHaveLength(0);
    });
  });

  describe('validateSummaryQuality', () => {
    it('should validate good quality summaries', () => {
      const goodSummary = `
**Summary**
• Well formatted summary with multiple points
• Contains proper bullet formatting
• Has sufficient content and structure
• Technical terms are well defined
      `;
      const originalLength = 1000;

      const validation = validateSummaryQuality(goodSummary, originalLength);

      expect(validation.isValid).toBe(true);
      expect(validation.quality).toBe('good');
      expect(validation.compressionRatio).toBeLessThan(0.8);
      expect(validation.issues).toHaveLength(0);
    });

    it('should identify short summaries as problematic', () => {
      const shortSummary = 'Too short';
      const originalLength = 1000;

      const validation = validateSummaryQuality(shortSummary, originalLength);

      expect(validation.isValid).toBe(false);
      expect(validation.issues).toContain('Summary appears too short');
      expect(validation.quality).toBe('needs_improvement');
    });

    it('should calculate compression ratio correctly', () => {
      const summary = 'A'.repeat(200); // 200 characters
      const originalLength = 1000; // 1000 characters

      const validation = validateSummaryQuality(summary, originalLength);

      expect(validation.compressionRatio).toBe(0.2);
    });

    it('should detect poor compression ratios', () => {
      const longSummary = 'A'.repeat(900); // Very long summary
      const originalLength = 1000;

      const validation = validateSummaryQuality(longSummary, originalLength);

      expect(validation.issues).toContain('Summary may not be sufficiently compressed');
      expect(validation.compressionRatio).toBe(0.9);
    });

    it('should detect lack of proper formatting', () => {
      const unformattedSummary = 'This is just plain text without any formatting or structure';
      const originalLength = 1000;

      const validation = validateSummaryQuality(unformattedSummary, originalLength);

      expect(validation.issues).toContain('Summary may lack proper formatting');
    });

    it('should handle edge cases', () => {
      // Empty summary
      const emptyValidation = validateSummaryQuality('', 1000);
      expect(emptyValidation.isValid).toBe(false);

      // Zero original length
      const zeroOriginalValidation = validateSummaryQuality('Some summary', 0);
      expect(zeroOriginalValidation.compressionRatio).toBe(Infinity);
    });
  });

  describe('Text Processing Functions', () => {
    it('should handle various text formats', () => {
      const complexSummary = `
**API Development Discussion**
• Team discussed **REST API** implementation strategies
  ◦ **HTTP methods** and status codes
  ◦ **Authentication** using JWT tokens
• Database integration covered extensively
  ◦ **MongoDB** for document storage
  ◦ **Indexing** strategies for performance

**Performance Metrics**
• **99.9% uptime** achieved consistently
• **Response times** under 200ms average

**Technical Terms & Definitions**  
• **REST:** Representational State Transfer architectural style
• **JWT:** JSON Web Token for secure authentication
• **MongoDB:** NoSQL document-oriented database
      `;

      const terms = extractTechnicalTerms(complexSummary);
      const quality = validateSummaryQuality(complexSummary, 2000);

      expect(terms.length).toBeGreaterThan(0);
      expect(quality.isValid).toBe(true);
      expect(quality.quality).toBe('good');
    });
  });

  describe('Integration-like Tests', () => {
    it('should process realistic meeting transcript summary', () => {
      const meetingSummary = `
**Weekly Standup Summary**

**Development Progress:**
• **Authentication Service** implementation completed
  ◦ **JWT token** validation with 15-minute expiration
  ◦ **OAuth 2.0** integration with Google and GitHub
• **Database Migration** from MySQL to MongoDB successful
  ◦ **Document-based** approach improving scalability
  ◦ **Query performance** improved from 250ms to 45ms

**Infrastructure Updates:**
• **Docker containerization** of all microservices complete
• **Kubernetes orchestration** with auto-scaling configured
• **Redis caching** layer achieving 85% hit rate

**Performance Metrics:**
• **99.9% uptime** maintained consistently
• **Response times** averaging under 200ms
• **Rate limiting** set at 100 requests per minute per user

**Next Week Goals:**
• **WebSocket** notification service implementation
• **CI/CD pipeline** setup with automated testing

**Technical Terms & Definitions**
• **JWT:** JSON Web Token for secure authentication
• **OAuth 2.0:** Open standard for access delegation
• **MongoDB:** Document-oriented NoSQL database
• **Docker:** Containerization platform for applications
• **Kubernetes:** Container orchestration system
• **Redis:** In-memory data structure store for caching
• **WebSocket:** Communication protocol for real-time data
• **CI/CD:** Continuous Integration/Continuous Deployment
      `;

      const terms = extractTechnicalTerms(meetingSummary);
      const quality = validateSummaryQuality(meetingSummary, 3000);

      // Should extract multiple technical terms
      expect(terms.length).toBeGreaterThanOrEqual(5);
      
      // Should find JWT term
      const jwtTerm = terms.find(term => term.term === 'JWT');
      expect(jwtTerm).toBeDefined();
      expect(jwtTerm?.definition).toContain('JSON Web Token');

      // Quality should be good
      expect(quality.isValid).toBe(true);
      expect(quality.quality).toBe('good');
      expect(quality.compressionRatio).toBeLessThan(0.7);
    });
  });
}); 