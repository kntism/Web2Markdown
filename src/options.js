document.addEventListener("DOMContentLoaded", () => {
  const saveButton = document.getElementById("save");
  const excludeTagsInput = document.getElementById("excludeTags");
  const useSiteProcessorsCheckbox = document.getElementById("useSiteProcessors");
  const processorsList = document.getElementById("processorsList");

  // Load saved settings
  chrome.storage.sync.get(
    ["excludeTags", "useSiteProcessors", "enabledProcessors"],
    (result) => {
      if (result.excludeTags) {
        excludeTagsInput.value = result.excludeTags;
      }
      if (result.useSiteProcessors !== undefined) {
        useSiteProcessorsCheckbox.checked = result.useSiteProcessors;
      }

      // Load processors
      loadProcessors(result.enabledProcessors || {});
    }
  );

  function loadProcessors(enabledProcessors) {
    // Get processors from the SiteProcessors module
    const processors =
      typeof SiteProcessors !== "undefined"
        ? SiteProcessors.getAllProcessors()
        : [];

    if (processors.length === 0) {
      processorsList.innerHTML =
        '<p style="color: #666; font-size: 13px;">No site processors available.</p>';
      return;
    }

    processorsList.innerHTML = "";

    processors.forEach((processor) => {
      const isEnabled = enabledProcessors[processor.name] !== false;

      const item = document.createElement("div");
      item.className = "processor-item";

      const domainsHtml = processor.domains
        .map((d) => `<code>${d}</code>`)
        .join(" ");

      item.innerHTML = `
        <div class="processor-info">
          <div class="processor-name">${processor.name}</div>
          <div class="processor-domains">${domainsHtml}</div>
        </div>
        <label class="checkbox-label processor-toggle">
          <input
            type="checkbox"
            class="processor-checkbox"
            data-processor="${processor.name}"
            ${isEnabled ? "checked" : ""}
          />
          <span>Enable</span>
        </label>
      `;

      processorsList.appendChild(item);
    });
  }

  saveButton.addEventListener("click", () => {
    const excludeTags = excludeTagsInput.value;
    const useSiteProcessors = useSiteProcessorsCheckbox.checked;

    // Collect processor enable/disable states
    const enabledProcessors = {};
    document.querySelectorAll(".processor-checkbox").forEach((checkbox) => {
      enabledProcessors[checkbox.dataset.processor] = checkbox.checked;
    });

    console.log("Saving settings:", {
      excludeTags,
      useSiteProcessors,
      enabledProcessors,
    });

    chrome.storage.sync.set(
      { excludeTags, useSiteProcessors, enabledProcessors },
      () => {
        // Update button text temporarily to show success
        const originalText = saveButton.textContent;
        saveButton.textContent = "Saved!";
        saveButton.style.backgroundColor = "#28a745";

        setTimeout(() => {
          saveButton.textContent = originalText;
          saveButton.style.backgroundColor = "";
        }, 1500);
      }
    );
  });
});
