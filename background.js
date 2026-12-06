/**
 * Service worker: context menu entry, keyboard command and conversion without
 * opening the popup. Shares the injectable files and settings with the popup.
 */
importScripts("src/shared.js");

const MENU_ID = "web2markdown-convert-page";
const COMMAND = "convert-page";
const MAX_DATA_URL_LENGTH = 1500000;

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: "Convert page to Markdown",
      contexts: ["page"],
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU_ID && tab && tab.id !== undefined) {
    convertTab(tab.id);
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== COMMAND) return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && tab.id !== undefined) {
    convertTab(tab.id);
  }
});

async function convertTab(tabId) {
  try {
    const settings = await chrome.storage.sync.get(
      Web2MarkdownShared.DEFAULT_SETTINGS
    );

    await chrome.scripting.executeScript({
      target: { tabId },
      files: Web2MarkdownShared.INJECTED_FILES,
    });

    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: extractPage,
      args: [settings],
    });

    const result = results && results[0] && results[0].result;
    if (!result || result.error) {
      throw new Error(result && result.error ? result.error : "Conversion failed.");
    }

    await saveResult(tabId, result);
    flashBadge("\u2713", "#14783b");
  } catch (error) {
    console.error("Web2Markdown:", error);
    flashBadge("!", "#b42318");
  }
}

async function saveResult(tabId, result) {
  if (result.markdown.length > MAX_DATA_URL_LENGTH) {
    // Very large pages: let the page download its own blob instead of building
    // a multi-megabyte data URL.
    await chrome.scripting.executeScript({
      target: { tabId },
      func: saveInPage,
      args: [result.markdown, result.title],
    });
    return;
  }

  await chrome.downloads.download({
    url:
      "data:text/markdown;charset=utf-8," + encodeURIComponent(result.markdown),
    filename: Web2MarkdownShared.markdownFileName(result.title),
    saveAs: false,
  });
}

/** Runs in the page. Serialized by chrome.scripting. */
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

/** Runs in the page for very large results. Serialized by chrome.scripting. */
function saveInPage(markdown, title) {
  Web2MarkdownShared.downloadMarkdown(markdown, title);
}

function flashBadge(text, color) {
  chrome.action.setBadgeBackgroundColor({ color });
  chrome.action.setBadgeText({ text });

  setTimeout(() => {
    chrome.action.setBadgeText({ text: "" });
  }, 2500);
}