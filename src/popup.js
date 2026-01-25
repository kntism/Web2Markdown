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

      // First inject the site processors module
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

          // Then inject turndown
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

              // Finally execute the conversion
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
    });
  });
}

function captureAndConvertBodyContent() {
  // Retrieve settings
  chrome.storage.sync.get(["excludeTags", "useSiteProcessors", "enabledProcessors"], (result) => {
    const excludeTags = result.excludeTags || "";
    const useSiteProcessors = result.useSiteProcessors !== false; // Default to true
    const enabledProcessors = result.enabledProcessors || {};

    convertBodyContent(excludeTags, useSiteProcessors, enabledProcessors);
  });

  function convertBodyContent(excludeTags, useSiteProcessors, enabledProcessors) {
    let markdown = "";

    // Try to use site-specific processor first
    if (useSiteProcessors && typeof SiteProcessors !== "undefined") {
      const processor = SiteProcessors.findProcessor(window.location.href);

      if (processor) {
        const processorKey = processor.name;
        const isEnabled = enabledProcessors[processorKey] !== false; // Default to true

        if (isEnabled) {
          console.log("Using site processor:", processor.name);
          try {
            markdown = processor.extract(document);
          } catch (e) {
            console.error("Site processor error:", e);
            markdown = ""; // Fallback to generic conversion
          }
        }
      }
    }

    // Generic conversion if no processor was used or failed
    if (!markdown) {
      markdown = genericConversion(excludeTags);
    }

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
    return turndownService.turndown(html);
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
