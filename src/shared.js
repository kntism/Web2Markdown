/**
 * Shared constants and helpers.
 *
 * Loaded in the popup, the options page and the service worker, and injected
 * into the page before the extractor. A classic script (no modules) so the
 * same file works with <script>, chrome.scripting and importScripts.
 */
(function (global) {
  "use strict";

  /**
   * Injection order matters: Turndown first, then its GFM plugin, then the
   * shared helpers each later file depends on.
   */
  var INJECTED_FILES = [
    "lib/turndown.js",
    "lib/turndown-plugin-gfm.js",
    "src/shared.js",
    "src/markdown.js",
    "lib/readability.js",
    "src/heuristicExtractor.js",
    "src/siteProcessors.js",
    "src/extractor.js",
  ];

  var DEFAULT_SETTINGS = {
    extractionMode: "smart",
    useSiteProcessors: true,
    enabledProcessors: {},
    excludeTags: "script,style,noscript",
    includeFrontMatter: true,
  };

  var MODES = [
    {
      value: "smart",
      label: "Smart",
      recommended: true,
      chain: "Site processor → Readability → Heuristic → whole page",
      description:
        "Uses a site-specific extractor when one matches, then Readability and a heuristic fallback before converting the whole page.",
    },
    {
      value: "readability",
      label: "Article only",
      chain: "Readability → whole page",
      description:
        "Best for articles and blog posts. Skips site processors and the heuristic extractor.",
    },
    {
      value: "generic",
      label: "Whole page",
      chain: "Body text with excluded tags removed",
      description:
        "Converts everything in the page body. Use Exclude tags to drop navigation, scripts and footers.",
    },
  ];

  var MAX_FILE_NAME_LENGTH = 120;
  var ILLEGAL_FILE_NAME_CHARS = /[<>:"/\\|?*\u0000-\u001f]+/g;
  var WHITESPACE_RUN = /\s+/g;
  var TAG_NAME = /^[a-z][a-z0-9-]*$/;

  /**
   * Turn an arbitrary page title into a safe download file name (without .md).
   */
  function sanitizeFileName(title, fallback) {
    var name = String(title == null ? "" : title)
      .replace(ILLEGAL_FILE_NAME_CHARS, "_")
      .replace(WHITESPACE_RUN, "_")
      .replace(/_+/g, "_")
      .replace(/^_+/, "")
      .slice(0, MAX_FILE_NAME_LENGTH)
      .replace(/[_.\s]+$/, "");

    return name || fallback || "page";
  }

  function markdownFileName(title, fallback) {
    return sanitizeFileName(title, fallback) + ".md";
  }

  /**
   * Prefix the body with a level-1 heading. Body is trimmed.
   */
  function buildMarkdown(title, body) {
    var heading = String(title == null ? "" : title).trim();
    var content = String(body == null ? "" : body).trim();

    if (!heading) {
      return content;
    }

    return "# " + heading + "\n\n" + content;
  }

  /**
   * Pull the first level-1 heading out of generated Markdown.
   */
  function titleFromMarkdown(markdown) {
    var match = /^#\s+(.+)$/m.exec(String(markdown == null ? "" : markdown));
    return match ? match[1].trim() : "";
  }

  /**
   * Parse the comma-separated excludeTags setting into valid tag names.
   */
  function parseExcludedTags(excludeTags) {
    return String(excludeTags == null ? "" : excludeTags)
      .split(",")
      .map(function (tag) {
        return tag.trim().toLowerCase();
      })
      .filter(function (tag) {
        return TAG_NAME.test(tag);
      });
  }

  /**
   * Normalize a date to YYYY-MM-DD without timezone drift.
   */
  function formatDate(value) {
    var text = String(value == null ? "" : value).trim();
    var match = /^(\d{4}-\d{2}-\d{2})/.exec(text);
    if (match) return match[1];

    var parsed = new Date(text);
    return isNaN(parsed.getTime()) ? text : parsed.toISOString().slice(0, 10);
  }

  /**
   * Quote a string for YAML front matter. JSON string escaping is valid YAML.
   */
  function yamlString(value) {
    return JSON.stringify(String(value == null ? "" : value));
  }

  /**
   * Build a YAML front matter block. Returns "" when there is nothing useful.
   */
  function buildFrontMatter(meta) {
    if (!meta || (!meta.title && !meta.url)) return "";

    var lines = ["---"];

    if (meta.title) lines.push("title: " + yamlString(meta.title));
    if (meta.url) lines.push("source: " + yamlString(meta.url));
    if (meta.author) lines.push("author: " + yamlString(meta.author));
    if (meta.published) lines.push("published: " + yamlString(meta.published));
    if (meta.site) lines.push("site: " + yamlString(meta.site));

    lines.push("extracted: " + yamlString(new Date().toISOString().slice(0, 10)));
    lines.push("---", "");

    return lines.join("\n");
  }

  /**
   * Optionally prepend front matter to the generated Markdown.
   */
  function buildDocument(markdown, meta, includeFrontMatter) {
    var body = String(markdown == null ? "" : markdown).trim();
    if (!includeFrontMatter) return body;

    var front = buildFrontMatter(meta);
    return front ? front + "\n" + body : body;
  }

  /**
   * Trigger a .md download. Returns the file name that was used.
   */
  function downloadMarkdown(markdown, title, fallbackTitle) {
    var text = String(markdown == null ? "" : markdown).replace(/\s+$/, "") + "\n";
    var fileName = markdownFileName(title, fallbackTitle);
    var blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");

    link.href = url;
    link.download = fileName;
    link.style.display = "none";

    document.body.appendChild(link);
    link.click();
    link.remove();

    // Revoke on the next tick so the download has started.
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 0);

    return fileName;
  }

  function legacyCopy(value) {
    return new Promise(function (resolve, reject) {
      var area = document.createElement("textarea");
      area.value = value;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.top = "-1000px";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();

      var copied = false;
      try {
        copied = document.execCommand("copy");
      } catch (error) {
        copied = false;
      }

      area.remove();

      if (copied) resolve();
      else reject(new Error("Copying is not available in this browser."));
    });
  }

  /**
   * Copy Markdown to the clipboard. The async Clipboard API needs a transient
   * user gesture, which a long conversion can outlive, so fall back to the
   * legacy path if it rejects.
   */
  function copyText(text) {
    var value = String(text == null ? "" : text);

    if (global.navigator && navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(value).catch(function () {
        return legacyCopy(value);
      });
    }

    return legacyCopy(value);
  }

  /**
   * Replace technical chrome.scripting errors with something actionable.
   */
  function explainInjectionError(message) {
    var text = String(message == null ? "" : message).trim();
    if (!text) return "Something went wrong. Try again.";

    if (
      /chrome:\/\/|chrome-extension:\/\/|extensions gallery|cannot be scripted|cannot access a chrome/i.test(
        text
      )
    ) {
      return "Chrome blocks extensions on this page. Open a normal web page and try again.";
    }

    if (/file:\/\/|file url|allow access to file urls/i.test(text)) {
      return 'Local files are blocked by default. Enable "Allow access to file URLs" for this extension in chrome://extensions.';
    }

    if (/no tab with id|no active tab|tab was closed/i.test(text)) {
      return "The page is no longer open. Open a web page and try again.";
    }

    if (/timed out|took too long/i.test(text)) {
      return "The page took too long to convert. Reload it and try again.";
    }

    if (/no readable content/i.test(text)) {
      return "No readable content was found on this page.";
    }

    return text;
  }

  global.Web2MarkdownShared = {
    INJECTED_FILES: INJECTED_FILES,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    MODES: MODES,
    sanitizeFileName: sanitizeFileName,
    markdownFileName: markdownFileName,
    buildMarkdown: buildMarkdown,
    titleFromMarkdown: titleFromMarkdown,
    parseExcludedTags: parseExcludedTags,
    formatDate: formatDate,
    yamlString: yamlString,
    buildFrontMatter: buildFrontMatter,
    buildDocument: buildDocument,
    downloadMarkdown: downloadMarkdown,
    copyText: copyText,
    explainInjectionError: explainInjectionError,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
