document.addEventListener("DOMContentLoaded", () => {
  const convertButton = document.getElementById("convertToMarkdown");
  const messageDiv = document.getElementById("message");

  convertButton.addEventListener("click", () => {
    messageDiv.textContent = "Converting...";
    convertPageToMarkdown()
      .then(() => {
        messageDiv.textContent = "Conversion successful! Download started.";
      })
      .catch((error) => {
        messageDiv.textContent = `Error: ${error.message}`;
      });
  });
});

function convertPageToMarkdown() {
  return new Promise((resolve, reject) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      let tab = tabs[0];

      // Inject scripts in order
      chrome.scripting.executeScript(
        {
          target: { tabId: tab.id },
          files: ["src/siteProcessors.js"],
        },
        () => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }

          chrome.scripting.executeScript(
            {
              target: { tabId: tab.id },
              files: ["lib/readability.js"],
            },
            () => {
              if (chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
                return;
              }

              chrome.scripting.executeScript(
                {
                  target: { tabId: tab.id },
                  files: ["src/heuristicExtractor.js"],
                },
                () => {
                  if (chrome.runtime.lastError) {
                    reject(new Error(chrome.runtime.lastError.message));
                    return;
                  }

                  chrome.scripting.executeScript(
                    {
                      target: { tabId: tab.id },
                      files: ["lib/turndown.js"],
                    },
                    () => {
                      if (chrome.runtime.lastError) {
                        reject(new Error(chrome.runtime.lastError.message));
                        return;
                      }

                      chrome.scripting.executeScript(
                        {
                          target: { tabId: tab.id },
                          func: captureAndConvertBodyContent,
                        },
                        () => {
                          if (chrome.runtime.lastError) {
                            reject(new Error(chrome.runtime.lastError.message));
                          } else {
                            resolve();
                          }
                        }
                      );
                    }
                  );
                }
              );
            }
          );
        }
      );
    });
  });
}

function captureAndConvertBodyContent() {
  // Retrieve settings
  chrome.storage.sync.get(
    ["excludeTags", "useSiteProcessors", "enabledProcessors", "extractionMode"],
    (result) => {
      const excludeTags = result.excludeTags || "";
      const useSiteProcessors = result.useSiteProcessors !== false;
      const enabledProcessors = result.enabledProcessors || {};
      const extractionMode = result.extractionMode || "smart";

      convertBodyContent(
        excludeTags,
        useSiteProcessors,
        enabledProcessors,
        extractionMode
      );
    }
  );

  function convertBodyContent(
    excludeTags,
    useSiteProcessors,
    enabledProcessors,
    extractionMode
  ) {
    let markdown = "";
    let title = document.title;

    // Tier 1: Site-specific processor (highest priority)
    if (
      useSiteProcessors &&
      extractionMode !== "generic" &&
      typeof SiteProcessors !== "undefined"
    ) {
      const processor = SiteProcessors.findProcessor(window.location.href);

      if (processor) {
        const processorKey = processor.name;
        const isEnabled = enabledProcessors[processorKey] !== false;

        if (isEnabled) {
          console.log("Using site processor:", processor.name);
          try {
            markdown = processor.extract(document);
            if (markdown) {
              downloadMarkdown(markdown);
              return;
            }
          } catch (e) {
            console.error("Site processor error:", e);
          }
        }
      }
    }

    // Tier 2: Readability (if not in generic mode)
    if (
      extractionMode !== "generic" &&
      typeof Readability !== "undefined"
    ) {
      console.log("Attempting Readability extraction...");
      try {
        const article = new Readability(document).parse();
        if (article && article.content) {
          title = article.title || title;
          const turndownService = new TurndownService({
            headingStyle: "atx",
            bulletListMarker: "-",
          });
          const bodyMarkdown = turndownService.turndown(article.content);
          markdown = `# ${title}\n\n${bodyMarkdown}`;
          console.log("Readability extraction successful");
          downloadMarkdown(markdown);
          return;
        }
      } catch (e) {
        console.error("Readability error:", e);
      }
    }

    // Tier 3: Heuristic extractor (if not in generic mode)
    if (extractionMode !== "generic" && typeof HeuristicExtractor !== "undefined") {
      console.log("Falling back to heuristic extraction...");
      try {
        const extracted = HeuristicExtractor.extract(document);
        if (extracted && extracted.content) {
          title = extracted.title || title;
          const turndownService = new TurndownService({
            headingStyle: "atx",
            bulletListMarker: "-",
          });
          const bodyMarkdown = turndownService.turndown(extracted.content);
          markdown = `# ${title}\n\n${bodyMarkdown}`;
          console.log("Heuristic extraction successful");
          downloadMarkdown(markdown);
          return;
        }
      } catch (e) {
        console.error("Heuristic extractor error:", e);
      }
    }

    // Tier 4: Generic conversion (original behavior)
    console.log("Using generic conversion...");
    markdown = genericConversion(excludeTags);
    downloadMarkdown(markdown);
  }

  function genericConversion(excludeTags) {
    function removeUnwantedTags(element) {
      const tagsToRemove = excludeTags
        .split(",")
        .map((tag) => tag.trim())
        .filter((tag) => tag !== "");

      tagsToRemove.forEach((tag) => {
        const elements = element.getElementsByTagName(tag);
        while (elements[0]) {
          elements[0].parentNode.removeChild(elements[0]);
        }
      });
    }

    const turndownService = new TurndownService();
    const bodyContent = document.body.cloneNode(true);
    removeUnwantedTags(bodyContent);
    const html = bodyContent.innerHTML;
    return `# ${document.title}\n\n${turndownService.turndown(html)}`;
  }

  function downloadMarkdown(markdown) {
    const pageTitle = document.title;
    const sanitizedTitle = pageTitle.replace(/[<>:"/\\|?*, ]+/g, "_");
    const fileName = `${sanitizedTitle}.md`;

    const blob = new Blob([markdown], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  }
}
