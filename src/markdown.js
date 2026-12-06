/**
 * Markdown conversion layer: one Turndown configuration for every extraction
 * tier, plus URL-normalisation rules and DOM cleanup helpers.
 */
(function (global) {
  "use strict";

  var Shared = global.Web2MarkdownShared;

  var TURNDOWN_OPTIONS = {
    headingStyle: "atx",
    hr: "---",
    bulletListMarker: "-",
    codeBlockStyle: "fenced",
  };

  var TRACKING_DATA_URL = /^data:/i;

  function cleanText(value) {
    return String(value == null ? "" : value)
      .replace(/\s+/g, " ")
      .trim();
  }

  /**
   * Resolve a URL against the page base. Keeps non-navigable schemes as-is.
   */
  function resolveUrl(value, baseUrl) {
    var raw = String(value == null ? "" : value).trim();
    if (!raw) return "";

    if (/^(javascript|mailto|tel|data):/i.test(raw)) return raw;

    try {
      var base = baseUrl || (typeof document !== "undefined" ? document.baseURI : "");
      return base ? new URL(raw, base).href : raw;
    } catch (error) {
      return raw;
    }
  }

  /**
   * Pick the best image URL: src, lazy-load attributes, then the largest
   * candidate in srcset. Data URIs are ignored so they never bloat the file.
   */
  function pickImageSource(node) {
    var attrs = ["src", "data-src", "data-original", "data-lazy-src", "data-url"];

    for (var i = 0; i < attrs.length; i += 1) {
      var value = node.getAttribute(attrs[i]);
      if (value && !TRACKING_DATA_URL.test(value.trim())) return value;
    }

    return pickLargestFromSrcset(
      node.getAttribute("srcset") || node.getAttribute("data-srcset")
    );
  }

  function pickLargestFromSrcset(srcset) {
    if (!srcset) return "";

    var best = "";
    var bestScore = -1;

    String(srcset)
      .split(",")
      .forEach(function (candidate) {
        var parts = candidate.trim().split(/\s+/);
        var url = parts[0];
        if (!url || TRACKING_DATA_URL.test(url)) return;

        var descriptor = parts[1] || "1x";
        var score = descriptor.indexOf("w") > -1
          ? parseInt(descriptor, 10)
          : parseFloat(descriptor) * 1000;

        if (isFinite(score) && score > bestScore) {
          bestScore = score;
          best = url;
        }
      });

    return best;
  }

  /**
   * Read the language from a <code> element. Readability removes class
   * attributes, so tagCodeLanguages() copies the language to a data attribute
   * before the clone is parsed.
   */
  function codeLanguage(code) {
    if (!code) return "";

    var tagged = code.getAttribute("data-w2m-lang") || "";
    if (tagged) return tagged;

    var className = code.getAttribute("class") || "";
    var match =
      /(?:language|lang)-([A-Za-z0-9#+._-]+)/.exec(className) ||
      /highlight-(?:source|text)-([A-Za-z0-9#+._-]+)/.exec(className);

    return match ? match[1] : "";
  }

  /**
   * Copy code-block languages to a data attribute before Readability strips
   * class names, so the fence keeps its language.
   */
  function tagCodeLanguages(root) {
    if (!root || !root.querySelectorAll) return;

    root.querySelectorAll("pre > code").forEach(function (code) {
      var language = codeLanguage(code);
      if (language) code.setAttribute("data-w2m-lang", language);
    });
  }

  function fencedBlock(code, language) {
    var body = String(code == null ? "" : code).replace(/\n$/, "");
    var runs = body.match(/^`{3,}/gm);
    var size = 3;

    if (runs) {
      runs.forEach(function (run) {
        if (run.length >= size) size = run.length + 1;
      });
    }

    var fence = "\u0060".repeat(size);
    return "\n\n" + fence + language + "\n" + body + "\n" + fence + "\n\n";
  }

  /**
   * Override the built-in link and image rules so the downloaded file keeps
   * working outside the page: relative URLs become absolute, lazy-loaded
   * images are found, and data: images are dropped.
   */
  function addRules(service, baseUrl) {
    service.addRule("image", {
      filter: "img",
      replacement: function (content, node) {
        var alt = cleanText(node.getAttribute("alt"));
        var src = resolveUrl(pickImageSource(node), baseUrl);
        var title = cleanText(node.getAttribute("title"));

        if (!src || TRACKING_DATA_URL.test(src)) return alt;

        return "![" + alt + "](" + src + (title ? ' "' + title + '"' : "") + ")";
      },
    });

    service.addRule("w2mFencedCodeBlock", {
      filter: function (node) {
        return (
          node.nodeName === "PRE" &&
          node.firstChild &&
          node.firstChild.nodeName === "CODE"
        );
      },
      replacement: function (content, node) {
        var code = node.firstChild;
        var language = codeLanguage(code);
        return fencedBlock(code.textContent, language);
      },
    });

    service.addRule("link", {
      filter: function (node) {
        return node.nodeName === "A" && !!node.getAttribute("href");
      },
      replacement: function (content, node) {
        var href = resolveUrl(node.getAttribute("href"), baseUrl);
        if (!href || /^javascript:/i.test(href)) return content;

        var text = content.trim() || cleanText(node.textContent);
        if (!text || /\n\s*\n/.test(text)) return text;

        var title = cleanText(node.getAttribute("title"));
        return "[" + text + "](" + href + (title ? ' "' + title + '"' : "") + ")";
      },
    });
  }

  /**
   * One Turndown configuration for every tier, so output style never varies.
   */
  function createTurndownService(baseUrl) {
    var service = new TurndownService(TURNDOWN_OPTIONS);
    var gfm = global.turndownPluginGfm;

    if (gfm && gfm.gfm) {
      service.use(gfm.gfm);
    }

    // These never contribute content and are noisy when present in the DOM.
    service.remove(["script", "style", "noscript", "template"]);

    addRules(
      service,
      baseUrl || (typeof document !== "undefined" ? document.baseURI : "")
    );

    return service;
  }

  /**
   * Clone the body, drop the excluded tags, return the remaining HTML.
   */
  function stripExcludedTags(root, excludeTags) {
    var clone = root.cloneNode(true);

    Shared.parseExcludedTags(excludeTags).forEach(function (tag) {
      var matches = clone.getElementsByTagName(tag);
      while (matches.length > 0) {
        matches[0].remove();
      }
    });

    return clone.innerHTML;
  }

  global.Web2MarkdownConverter = {
    TURNDOWN_OPTIONS: TURNDOWN_OPTIONS,
    resolveUrl: resolveUrl,
    pickImageSource: pickImageSource,
    tagCodeLanguages: tagCodeLanguages,
    createTurndownService: createTurndownService,
    stripExcludedTags: stripExcludedTags,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
