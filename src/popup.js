const Shared = globalThis.Web2MarkdownShared;

const STATUS_ICONS = {
  loading:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.2-8.56" /></svg>',
  success:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>',
  error:
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 8v4" /><path d="M12 16h.01" /></svg>',
};

const CONVERT_TIMEOUT_MS = 20000;

document.addEventListener("DOMContentLoaded", () => {
  const message = document.getElementById("message");
  const optionsButton = document.getElementById("openOptions");
  const downloadButton = document.getElementById("downloadButton");
  const copyButton = document.getElementById("copyButton");

  optionsButton.addEventListener("click", () => {
    chrome.runtime.openOptionsPage();
  });

  downloadButton.addEventListener("click", () => runAction("download"));
  copyButton.addEventListener("click", () => runAction("copy"));

  async function runAction(action) {
    const button = action === "copy" ? copyButton : downloadButton;

    setBusy(button);
    renderStatus(message, {
      state: "loading",
      title: "Converting",
      detail: "Extracting the current page",
    });

    try {
      const result = await convertPage();

      if (action === "copy") {
        try {
          await Shared.copyText(result.markdown);
        } catch (error) {
          renderStatus(message, {
            state: "error",
            title: "Couldn't copy",
            detail: error.message,
          });
          return;
        }

        renderStatus(message, {
          state: "success",
          title: "Copied",
          tag: result.tier,
          detail: "Markdown copied to the clipboard",
        });
      } else {
        let fileName;
        try {
          fileName = Shared.downloadMarkdown(result.markdown, result.title);
        } catch (error) {
          renderStatus(message, {
            state: "error",
            title: "Couldn't save",
            detail: error.message,
          });
          return;
        }

        renderStatus(message, {
          state: "success",
          title: "Saved",
          tag: result.tier,
          detail: fileName,
          isFile: true,
        });
      }
    } catch (error) {
      console.error("Web2Markdown:", error);
      renderStatus(message, {
        state: "error",
        title: "Couldn't convert",
        detail: Shared.explainInjectionError(error.message),
      });
    } finally {
      clearBusy();
    }
  }

  function setBusy(button) {
    downloadButton.disabled = true;
    copyButton.disabled = true;
    downloadButton.classList.remove("is-busy");
    copyButton.classList.remove("is-busy");
    button.classList.add("is-busy");
    button.setAttribute("aria-busy", "true");
  }

  function clearBusy() {
    downloadButton.disabled = false;
    copyButton.disabled = false;
    downloadButton.classList.remove("is-busy");
    copyButton.classList.remove("is-busy");
    downloadButton.removeAttribute("aria-busy");
    copyButton.removeAttribute("aria-busy");
  }
});

async function convertPage() {
  const settings = await chrome.storage.sync.get(Shared.DEFAULT_SETTINGS);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab || tab.id === undefined) {
    throw new Error("No active tab found.");
  }

  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: Shared.INJECTED_FILES,
  });

  const injection = chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: extractPage,
    args: [settings],
  });

  const results = await withTimeout(injection, CONVERT_TIMEOUT_MS);
  const result = results && results[0] && results[0].result;

  if (!result) {
    throw new Error("Conversion did not return a result.");
  }

  if (result.error) {
    throw new Error(result.error);
  }

  return result;
}

/**
 * Runs inside the page (isolated world). Must stay self-contained: it is
 * serialized and injected with chrome.scripting.executeScript({ func }).
 */
function extractPage(settings) {
  try {
    return Web2MarkdownExtractor.extract(
      document,
      window.location.href,
      settings
    );
  } catch (error) {
    return { error: error && error.message ? error.message : String(error) };
  }
}

function withTimeout(promise, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new Error("The page took too long to convert. Reload it and try again.")
      );
    }, timeoutMs);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

/**
 * Render one status row. All dynamic text goes through textContent, so page
 * titles and file names can never inject markup into the popup.
 */
function renderStatus(element, status) {
  if (!status) {
    element.hidden = true;
    element.replaceChildren();
    return;
  }

  element.hidden = false;
  element.dataset.state = status.state;

  const icon = document.createElement("span");
  icon.className = "status-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.innerHTML = STATUS_ICONS[status.state] || "";

  const body = document.createElement("div");
  body.className = "status-body";

  const line = document.createElement("div");
  line.className = "status-line";

  const title = document.createElement("span");
  title.className = "status-title";
  title.textContent = status.title;
  line.append(title);

  if (status.tag) {
    const tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = status.tag;
    line.append(tag);
  }

  body.append(line);

  if (status.detail) {
    const detail = document.createElement("div");
    detail.className = "status-detail";

    if (status.isFile) {
      detail.classList.add("is-file");
      detail.title = status.detail;
      appendFileName(detail, status.detail);
    } else {
      detail.textContent = status.detail;
    }

    body.append(detail);
  }

  element.replaceChildren(icon, body);
}

/**
 * Prefer wrapping a long file name after its separators instead of slicing a
 * word in half. <wbr> adds no characters, so copied text is unchanged.
 */
function appendFileName(container, fileName) {
  const parts = fileName.split(/(?<=[_\-/])/);

  parts.forEach((part, index) => {
    container.append(document.createTextNode(part));
    if (index < parts.length - 1) {
      container.append(document.createElement("wbr"));
    }
  });
}