/**
 * Heuristic Content Extractor
 *
 * A fallback content extraction strategy when Readability fails.
 * Uses semantic HTML selectors and noise removal patterns.
 */

// var (not const) so popup.js can re-inject this file into the same tab.
var HeuristicExtractor = (() => {
  'use strict';

  // Noise element selectors - elements that typically contain non-content
  const NOISE_SELECTORS = [
    // Navigation elements
    'nav',
    '[role="navigation"]',
    '.nav',
    '.navigation',
    '.navbar',
    '.menu',

    // Sidebars
    'aside',
    '.sidebar',
    '.side-bar',
    '[role="complementary"]',

    // Footer
    'footer',
    '.footer',
    '[role="contentinfo"]',

    // Header (site-level, not article headers)
    'header:not(article header)',
    '.site-header',
    '.page-header',

    // Comments
    '.comments',
    '.comment-section',
    '#comments',
    '[role="comment"]',
    '.disqus',

    // Related content
    '.related',
    '.related-posts',
    '.more-from',
    '.recommended',

    // Social sharing
    '.share',
    '.share-buttons',
    '.social-share',
    '.sharing',

    // Pagination
    '.pagination',
    '.pager',
    '.page-nav',

    // Breadcrumbs
    '.breadcrumb',
    '.breadcrumbs',
    '[role="breadcrumb"]',

    // Search
    '.search',
    '.search-box',

    // Ads and promotions
    '.ad',
    '.ads',
    '.advertisement',
    '.sponsored',
    '.promo',
    '.promotion',

    // Author info boxes (keep in article content)
    '.author-box',
    '.author-info',

    // Newsletter signup
    '.newsletter',
    '.subscribe',

    // Tags and categories
    '.tags',
    '.categories',
    '.meta',

    // Scripts and styles
    'script',
    'style',
    'noscript',
    'iframe',

    // Utility elements
    '.hidden',
    '[hidden]',
    '.sr-only'
  ];

  // Content area selectors in priority order
  const CONTENT_SELECTORS = [
    // Semantic HTML5
    'article',
    'main',
    '[role="main"]',

    // Common article classes
    '.post',
    '.article',
    '.entry',
    '.content',

    // Specific content containers
    '.post-content',
    '.article-content',
    '.entry-content',
    '.main-content',

    // WordPress themes
    '.post-body',
    '.article-body',
    '.story-body',

    // Blog platforms
    '.markdown',
    '.prose',
    '.rich-text',

    // Generic body as last resort
    'body'
  ];

  /**
   * Remove noise elements from a cloned DOM
   */
  function removeNoise(clone) {
    NOISE_SELECTORS.forEach(selector => {
      try {
        clone.querySelectorAll(selector).forEach(el => {
          el.remove();
        });
      } catch (e) {
        // Selector may be invalid in some browsers, ignore
      }
    });

    // Remove empty elements after noise removal
    clone.querySelectorAll('div, span, p').forEach(el => {
      const text = el.textContent.trim();
      const hasImages = el.querySelector('img');
      if (!text && !hasImages && el.children.length === 0) {
        el.remove();
      }
    });
  }

  /**
   * Find the main content area using priority selectors
   */
  function findContentArea(clone) {
    for (const selector of CONTENT_SELECTORS) {
      const element = clone.querySelector(selector);
      if (element) {
        // Check if element has substantial content
        const textLength = element.textContent.trim().length;
        if (textLength > 200) { // Minimum content threshold
          return element;
        }
      }
    }

    // Fallback to body
    return clone.querySelector('body') || clone;
  }

  /**
   * Extract title from document
   */
  function extractTitle(doc) {
    // Try meta tags first (more reliable)
    const ogTitle = doc.querySelector('meta[property="og:title"]');
    const twitterTitle = doc.querySelector('meta[name="twitter:title"]');
    const h1 = doc.querySelector('h1');

    if (ogTitle) return ogTitle.getAttribute('content');
    if (twitterTitle) return twitterTitle.getAttribute('content');
    if (h1) return h1.textContent.trim();

    // Fallback to document title
    return doc.title;
  }

  /**
   * Main extraction function
   * Returns an object with title and content HTML
   */
  function extract(doc) {
    // Clone the body to avoid modifying the original document
    const clone = doc.body.cloneNode(true);

    // Remove noise elements
    removeNoise(clone);

    // Find main content area
    const contentArea = findContentArea(clone);

    // Extract title
    const title = extractTitle(doc);

    return {
      title: title,
      content: contentArea.innerHTML
    };
  }

  // Public API
  return {
    extract
  };

})();

// Export for use in content script
if (typeof module !== 'undefined' && module.exports) {
  module.exports = HeuristicExtractor;
}
