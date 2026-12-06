/**
 * Extraction orchestrator.
 *
 * Runs inside the page (isolated world) after the libraries are injected.
 * Chooses a strategy chain from the settings, converts the winning result to
 * Markdown and attaches page metadata for the optional front matter.
 */
(function (global) {
  "use strict";

  var Shared = global.Web2MarkdownShared;

  // Below this many characters a Readability result is treated as suspicious
  // (paywall teaser, cookie wall, wrong container) and compared with the rest.
  var MIN_CONTENT_LENGTH = 250;

  /**
   * Strategy chain for a settings object. Pure, so it can be unit tested.
   */
  function planStrategies(settings) {
    var mode = settings && settings.extractionMode ? settings.extractionMode : "smart";

    if (mode === "generic") return ["generic"];
    if (mode === "readability") return ["readability", "generic"];

    var plan = [];
    if (!settings || settings.useSiteProcessors !== false) plan.push("site");
    plan.push("readability", "heuristic", "generic");
    return plan;
  }

  function findProcessor(url, settings) {
    if (!global.SiteProcessors) return null;

    var processor = SiteProcessors.findProcessor(url);
    if (!processor) return null;

    var enabled = (settings && settings.enabledProcessors) || {};
    return enabled[processor.name] === false ? null : processor;
  }

  function metaContent(doc, selector) {
    var element = doc.querySelector(selector);
    return element ? String(element.getAttribute("content") || "").trim() : "";
  }

  function hostname(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, "");
    } catch (error) {
      return "";
    }
  }

  /**
   * Page-level metadata. Strategy-specific values are merged over these.
   */
  function collectMeta(doc, url) {
    var published =
      metaContent(doc, 'meta[property="article:published_time"]') ||
      metaContent(doc, 'meta[name="date"]') ||
      metaContent(doc, 'meta[itemprop="datePublished"]');

    return {
      title:
        metaContent(doc, 'meta[property="og:title"]') ||
        metaContent(doc, 'meta[name="twitter:title"]') ||
        doc.title ||
        "",
      url: url || "",
      author:
        metaContent(doc, 'meta[name="author"]') ||
        metaContent(doc, 'meta[property="article:author"]') ||
        "",
      published: published ? Shared.formatDate(published) : "",
      site: metaContent(doc, 'meta[property="og:site_name"]') || hostname(url),
    };
  }

  function mergeMeta(base, extra) {
    var merged = {};
    var keys = ["title", "url", "author", "published", "site"];

    keys.forEach(function (key) {
      var value = extra && extra[key] ? extra[key] : base && base[key];
      if (value) merged[key] = value;
    });

    return merged;
  }

  /**
   * Count the text in an HTML fragment, to compare short candidates.
   */
  function textLength(doc, html) {
    var container = doc.createElement("div");
    container.innerHTML = html;
    return container.textContent.trim().length;
  }

  function finish(tier, meta, markdown, settings) {
    var body = String(markdown == null ? "" : markdown).trim();
    if (!body) {
      throw new Error(tier + " extraction returned no content.");
    }

    return {
      tier: tier,
      title: meta.title || "",
      markdown: Shared.buildDocument(
        body,
        meta,
        settings.includeFrontMatter !== false
      ),
      meta: meta,
    };
  }

  /**
   * Convert the page. Returns { tier, title, markdown, meta } or throws.
   */
  function extract(doc, url, settings) {
    settings = settings || {};

    var plan = planStrategies(settings);
    var pageMeta = collectMeta(doc, url);
    var shortCandidates = [];
    var lastError = null;

    for (var i = 0; i < plan.length; i += 1) {
      var strategy = plan[i];

      try {
        if (strategy === "site") {
          var processor = findProcessor(url, settings);
          if (!processor) continue;

          var output = processor.extract(doc);
          var siteMarkdown =
            typeof output === "string" ? output : output && output.markdown;
          var siteMeta = output && typeof output === "object" ? output.meta : null;

          if (siteMarkdown && siteMarkdown.trim()) {
            var siteTitle =
              (siteMeta && siteMeta.title) ||
              Shared.titleFromMarkdown(siteMarkdown) ||
              pageMeta.title;
            return finish(
              processor.name,
              mergeMeta(pageMeta, Object.assign({}, siteMeta, { title: siteTitle })),
              siteMarkdown,
              settings
            );
          }
          continue;
        }

        if (strategy === "readability") {
          if (typeof Readability === "undefined") continue;

          // Readability mutates the document it receives, so give it a clone.
          // Otherwise the heuristic and whole-page fallbacks would see a page
          // that has already been stripped.
          var clone = doc.cloneNode(true);
          Web2MarkdownConverter.tagCodeLanguages(clone);
          var article = new Readability(clone).parse();
          if (!article || !article.content) continue;

          var title = article.title || pageMeta.title;
          var body = Web2MarkdownConverter.createTurndownService(url).turndown(
            article.content
          );
          var markdown = Shared.buildMarkdown(title, body);
          var meta = mergeMeta(pageMeta, {
            title: title,
            author: article.byline,
            published: article.publishedTime
              ? Shared.formatDate(article.publishedTime)
              : "",
            site: article.siteName,
          });

          if (
            settings.extractionMode !== "smart" ||
            textLength(doc, article.content) >= MIN_CONTENT_LENGTH
          ) {
            return finish("readability", meta, markdown, settings);
          }

          shortCandidates.push({
            tier: "readability",
            meta: meta,
            markdown: markdown,
            weight: textLength(doc, article.content),
          });
          continue;
        }

        if (strategy === "heuristic") {
          if (!global.HeuristicExtractor) continue;

          var extracted = HeuristicExtractor.extract(doc);
          if (!extracted || !extracted.content) continue;

          var heuristicTitle = extracted.title || pageMeta.title;
          var heuristicBody =
            Web2MarkdownConverter.createTurndownService(url).turndown(
              extracted.content
            );
          var heuristicMarkdown = Shared.buildMarkdown(
            heuristicTitle,
            heuristicBody
          );
          var heuristicMeta = mergeMeta(pageMeta, { title: heuristicTitle });
          var heuristicWeight = textLength(doc, extracted.content);

          if (heuristicWeight >= MIN_CONTENT_LENGTH) {
            return finish("heuristic", heuristicMeta, heuristicMarkdown, settings);
          }

          shortCandidates.push({
            tier: "heuristic",
            meta: heuristicMeta,
            markdown: heuristicMarkdown,
            weight: heuristicWeight,
          });
          continue;
        }

        if (strategy === "generic") {
          if (!doc.body) throw new Error("This page has no body to convert.");

          var html = Web2MarkdownConverter.stripExcludedTags(
            doc.body,
            settings.excludeTags || ""
          );
          var genericBody =
            Web2MarkdownConverter.createTurndownService(url).turndown(html);
          var genericTitle = pageMeta.title || doc.title || "Untitled page";
          var genericMeta = mergeMeta(pageMeta, { title: genericTitle });
          var genericMarkdown = Shared.buildMarkdown(genericTitle, genericBody);

          shortCandidates.sort(function (a, b) {
            return b.weight - a.weight;
          });

          var best = shortCandidates[0];
          if (best && best.weight > textLength(doc, html)) {
            return finish(best.tier, best.meta, best.markdown, settings);
          }

          if (genericBody.trim()) {
            return finish("generic", genericMeta, genericMarkdown, settings);
          }
        }
      } catch (error) {
        lastError = error;
        console.error("Web2Markdown " + strategy + " error:", error);
      }
    }

    if (lastError) throw lastError;
    throw new Error("No readable content was found on this page.");
  }

  global.Web2MarkdownExtractor = {
    MIN_CONTENT_LENGTH: MIN_CONTENT_LENGTH,
    planStrategies: planStrategies,
    collectMeta: collectMeta,
    extract: extract,
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
