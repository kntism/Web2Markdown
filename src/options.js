const Shared = globalThis.Web2MarkdownShared;

document.addEventListener("DOMContentLoaded", async () => {
  const elements = {
    version: document.getElementById("version"),
    modeList: document.getElementById("modeList"),
    useSiteProcessors: document.getElementById("useSiteProcessors"),
    processorsList: document.getElementById("processorsList"),
    processorsEmpty: document.getElementById("processorsEmpty"),
    includeFrontMatter: document.getElementById("includeFrontMatter"),
    excludeTags: document.getElementById("excludeTags"),
    save: document.getElementById("save"),
    reset: document.getElementById("reset"),
    saveStatus: document.getElementById("saveStatus"),
  };

  let statusTimer = null;

  elements.version.textContent = "v" + chrome.runtime.getManifest().version;
  elements.modeList.addEventListener("change", updateSelectedMode);
  elements.save.addEventListener("click", saveSettings);
  elements.reset.addEventListener("click", resetSettings);

  let settings = Shared.DEFAULT_SETTINGS;
  try {
    settings = await chrome.storage.sync.get(Shared.DEFAULT_SETTINGS);
  } catch (error) {
    setStatus("Couldn't load settings: " + error.message, "error");
  }

  applySettings(settings);

  function applySettings(current) {
    renderModes(current.extractionMode);
    elements.useSiteProcessors.checked = current.useSiteProcessors !== false;
    elements.includeFrontMatter.checked = current.includeFrontMatter !== false;
    elements.excludeTags.value = current.excludeTags || "";
    renderProcessors(current.enabledProcessors || {});
  }

  function renderModes(selected) {
    elements.modeList.replaceChildren();

    Shared.MODES.forEach((mode) => {
      const label = document.createElement("label");
      label.className = "mode";
      label.dataset.value = mode.value;

      const input = document.createElement("input");
      input.type = "radio";
      input.name = "extractionMode";
      input.value = mode.value;
      input.checked = mode.value === selected;
      label.classList.toggle("is-selected", input.checked);

      const body = document.createElement("span");
      body.className = "mode-body";

      const head = document.createElement("span");
      head.className = "mode-head";

      const title = document.createElement("span");
      title.className = "mode-title";
      title.textContent = mode.label;
      head.append(title);

      if (mode.recommended) {
        const badge = document.createElement("span");
        badge.className = "mode-badge";
        badge.textContent = "Recommended";
        head.append(badge);
      }

      const description = document.createElement("span");
      description.className = "mode-desc";
      description.textContent = mode.description;

      const chain = document.createElement("span");
      chain.className = "mode-chain";
      chain.textContent = mode.chain;

      body.append(head, description, chain);
      label.append(input, body);
      elements.modeList.append(label);
    });
  }

  function updateSelectedMode() {
    elements.modeList.querySelectorAll(".mode").forEach((label) => {
      const input = label.querySelector("input");
      label.classList.toggle("is-selected", input.checked);
    });
  }

  function renderProcessors(enabledProcessors) {
    const processors =
      typeof SiteProcessors !== "undefined"
        ? SiteProcessors.getAllProcessors()
        : [];

    elements.processorsList.replaceChildren();
    elements.processorsEmpty.hidden = processors.length > 0;

    processors.forEach((processor) => {
      const isEnabled = enabledProcessors[processor.name] !== false;

      const row = document.createElement("div");
      row.className = "processor";

      const info = document.createElement("div");

      const name = document.createElement("div");
      name.className = "processor-name";
      name.textContent = processor.name;

      const domains = document.createElement("div");
      domains.className = "domains";

      processor.domains.forEach((domain) => {
        const code = document.createElement("code");
        code.textContent = domain;
        domains.append(code);
      });

      info.append(name, domains);

      const label = document.createElement("label");
      label.className = "switch";

      const input = document.createElement("input");
      input.type = "checkbox";
      input.className = "processor-checkbox";
      input.dataset.processor = processor.name;
      input.checked = isEnabled;
      input.setAttribute("aria-label", "Enable " + processor.name);

      const track = document.createElement("span");
      track.className = "switch-track";
      track.setAttribute("aria-hidden", "true");

      label.append(input, track);
      row.append(info, label);
      elements.processorsList.append(row);
    });
  }

  function readForm() {
    const selected = elements.modeList.querySelector(
      'input[name="extractionMode"]:checked'
    );

    const enabledProcessors = {};
    elements.processorsList
      .querySelectorAll(".processor-checkbox")
      .forEach((checkbox) => {
        enabledProcessors[checkbox.dataset.processor] = checkbox.checked;
      });

    return {
      extractionMode: selected ? selected.value : "smart",
      useSiteProcessors: elements.useSiteProcessors.checked,
      includeFrontMatter: elements.includeFrontMatter.checked,
      excludeTags: elements.excludeTags.value,
      enabledProcessors,
    };
  }

  async function saveSettings() {
    try {
      await chrome.storage.sync.set(readForm());
      setStatus("Saved.", "success");
    } catch (error) {
      setStatus("Couldn't save: " + error.message, "error");
    }
  }

  async function resetSettings() {
    try {
      await chrome.storage.sync.set(Shared.DEFAULT_SETTINGS);
      applySettings(Shared.DEFAULT_SETTINGS);
      setStatus("Defaults restored.", "success");
    } catch (error) {
      setStatus("Couldn't reset: " + error.message, "error");
    }
  }

  function setStatus(text, state) {
    clearTimeout(statusTimer);
    elements.saveStatus.textContent = text;
    elements.saveStatus.dataset.state = state || "";

    if (state === "success") {
      statusTimer = setTimeout(() => {
        elements.saveStatus.textContent = "";
        elements.saveStatus.dataset.state = "";
      }, 3000);
    }
  }
});