/**
 * Site Processors - Site-specific content extraction handlers
 *
 * Processor interface:
 * {
 *   name: string,           // Human-readable name
 *   domains: string[],      // Matching domains
 *   match: function(url),   // Optional: fine-grained URL matching
 *   extract: function(doc)  // Returns markdown string
 * }
 */

const SiteProcessors = (() => {
  'use strict';

  // ============================================================================
  // Twitter/X Article Processor
  // ============================================================================
  const twitterProcessor = {
    name: 'Twitter/X Articles',
    domains: ['x.com', 'twitter.com', 'mobile.x.com', 'mobile.twitter.com'],

    match(url) {
      // Process article pages (long-form posts) and status pages
      return url.includes('/article/') || url.includes('/status/');
    },

    extract(doc) {
      // Get the clean article HTML
      const articleHtml = this.extractArticleHtml(doc);

      // Use TurndownService to convert HTML to Markdown (preserves formatting)
      const turndownService = (typeof TurndownService !== 'undefined')
        ? new TurndownService({
            headingStyle: 'atx',
            bulletListMarker: '-'
          })
        : null;

      if (!turndownService) {
        console.error('TurndownService not available');
        return '';
      }

      const bodyMarkdown = turndownService.turndown(articleHtml);

      // Build final markdown with header info
      const lines = [];

      // Extract title from meta tags (more reliable)
      const metaTitle = doc.querySelector('meta[property="og:title"]');
      const title = metaTitle ? metaTitle.getAttribute('content') : doc.title;

      if (title && !title.startsWith('要查看键盘快捷键')) {
        lines.push('# ' + title.split(' / ')[0].trim());
        lines.push('');
      }

      // Extract author information
      const authorInfo = this.extractAuthorInfo(doc);
      if (authorInfo) {
        lines.push(authorInfo);
        lines.push('---');
        lines.push('');
      }

      lines.push(bodyMarkdown);

      return lines.join('\n');
    },

    extractAuthorInfo(doc) {
      const lines = [];

      // Author name - try multiple selectors
      const authorNameSelectors = [
        '[data-testid="User-Name"] span',
        'article [data-testid="User-Name"] span',
        '.tweet [data-testid="User-Name"] span',
        'a[role="link"] span',
        '[data-testid="UserDescription"]'
      ];

      let authorName = '';
      let authorUsername = '';

      // Find author elements - look for username pattern
      const usernamePattern = /^@[\w_]+$/;
      const allSpans = doc.querySelectorAll('span');

      for (const span of allSpans) {
        const text = span.textContent.trim();
        if (usernamePattern.test(text) && !authorUsername) {
          authorUsername = text;
        }
        // Author name is usually near the username and not a username
        if (text && text.length > 2 && !usernamePattern.test(text) &&
            !text.includes('@') && !text.includes('http') &&
            text.length < 50 && !authorName) {
          // Check if near a username
          const parent = span.closest('[data-testid="User-Name"], article, .tweet');
          if (parent) {
            const hasUsername = parent.textContent.includes('@');
            if (hasUsername && authorUsername) {
              authorName = text;
            }
          }
        }
        if (authorName && authorUsername) break;
      }

      // Fallback: try to get from meta tags
      if (!authorName) {
        const metaAuthor = doc.querySelector('meta[name="author"]');
        if (metaAuthor) authorName = metaAuthor.getAttribute('content');
      }

      if (authorName) lines.push('**作者**: ' + authorName);
      if (authorUsername) lines.push('**用户名**: ' + authorUsername);

      // Extract publication date if available
      const timeEl = doc.querySelector('time');
      if (timeEl) {
        const datetime = timeEl.getAttribute('datetime');
        if (datetime) {
          const date = new Date(datetime).toLocaleDateString('zh-CN');
          lines.push('**发布时间**: ' + date);
        }
      }

      return lines.length > 0 ? lines.join('\n') : null;
    },

    extractArticleHtml(doc) {
      // Try to find the main tweet/article container
      const tweetEl = doc.querySelector('[data-testid="tweet"]');

      if (!tweetEl) {
        // Fallback to body if no tweet found
        return doc.body.innerHTML;
      }

      // Clone to avoid modifying original DOM
      const clone = tweetEl.cloneNode(true);

      // Remove unwanted elements inside the tweet
      const removeSelectors = [
        // Action buttons (reply, retweet, like, etc.)
        '[data-testid="reply"]',
        '[data-testid="retweet"]',
        '[data-testid="retweetWithComment"]',
        '[data-testid="like"]',
        '[data-testid="unlike"]',
        '[data-testid="bookmark"]',
        '[data-testid="share"]',
        // Stats/metrics display
        'a[role="link"][href*="/analytics"]',
        // Icons and decorative elements
        'svg',
        // Subscription/promotion elements
        '[data-testid="placementTracking"]',
        // Translation notice
        '[data-testid="translation"]',
      ];

      removeSelectors.forEach(selector => {
        try {
          clone.querySelectorAll(selector).forEach(el => el.remove());
        } catch (e) {
          // Some selectors may not be supported in all browsers
        }
      });

      // Remove elements containing specific text patterns
      clone.querySelectorAll('div, span').forEach(el => {
        const text = el.textContent.trim();
        // Remove stats like "35", "187", "1,765", "12万"
        if (/^[\d,]+$/.test(text) || /^[\d.]+万$/.test(text) || /^[\d.]+K$/.test(text)) {
          // Check if it's a standalone number element
          if (el.children.length === 0 || (el.children.length === 1 && el.children[0].tagName === 'SPAN')) {
            el.remove();
          }
        }
        // Remove interactive elements text
        if (['订阅', '取消关注', '回复', '转发', '赞', '书签', '分享'].includes(text)) {
          el.remove();
        }
      });

      // Remove empty divs and spans
      clone.querySelectorAll('div, span').forEach(el => {
        if (!el.textContent.trim() && !el.querySelector('img')) {
          el.remove();
        }
      });

      // Remove links that are just navigation elements
      clone.querySelectorAll('a[href*="/i/"]').forEach(el => el.remove());

      return clone.innerHTML;
    }
  };

  // ============================================================================
  // Processor Registry
  // ============================================================================
  const processors = [twitterProcessor];

  /**
   * Find a matching processor for the current page
   */
  function findProcessor(url) {
    const hostname = new URL(url).hostname.replace('www.', '');

    for (const processor of processors) {
      // Check domain match
      const domainMatch = processor.domains.some(domain => {
        const cleanDomain = domain.replace('www.', '');
        return hostname === cleanDomain || hostname.endsWith('.' + cleanDomain);
      });

      if (domainMatch) {
        // Check custom match function if provided
        if (processor.match && !processor.match(url)) {
          continue;
        }
        return processor;
      }
    }

    return null;
  }

  /**
   * Get all registered processors
   */
  function getAllProcessors() {
    return processors.map(p => ({
      name: p.name,
      domains: p.domains,
      enabled: true
    }));
  }

  // Public API
  return {
    findProcessor,
    getAllProcessors
  };

})();

// Export for use in content script
if (typeof module !== 'undefined' && module.exports) {
  module.exports = SiteProcessors;
}
