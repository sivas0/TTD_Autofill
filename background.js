// TTD Pilgrim Autofill - Background Service Worker (v3.4.0)
// Manages Context Menus, Keyboard Shortcuts, and Relay for Multi-Mode Assistant.
// 100% Local Storage - Zero external telemetry - Never auto-submits forms.

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "ttd-autofill-action",
      title: "⚡ 1-Click Autofill Form",
      contexts: ["page", "editable"]
    });

    chrome.contextMenus.create({
      id: "ttd-toggle-dock",
      title: "📋 Toggle Rapid Paste Dock",
      contexts: ["page", "editable"]
    });

    chrome.contextMenus.create({
      id: "ttd-copy-next",
      title: "⏩ Copy Next Pilgrim Detail",
      contexts: ["page", "editable"]
    });
  });
});

async function getStoredPilgrimRows() {
  return new Promise((resolve) => {
    chrome.storage.local.get(["profiles", "selectedProfiles", "pilgrimCount"], (res) => {
      const allProfiles = res.profiles || [];
      const count = parseInt(res.pilgrimCount || "1", 10);
      const selected = res.selectedProfiles || [];
      const rows = [];

      for (let i = 0; i < count; i++) {
        const id = selected[i] || (allProfiles[i] ? allProfiles[i].id : allProfiles[0]?.id);
        const p = allProfiles.find(x => x.id === id) || allProfiles[0] || null;
        if (p) rows.push(p);
      }
      resolve(rows);
    });
  });
}

// Run MAIN-world autofill when allowed (HTTP/HTTPS), falling back to content.js for extension test pages
async function triggerAutofillInTab(tab) {
  if (!tab?.id) return;
  const rows = await getStoredPilgrimRows();
  if (!rows.length) {
    chrome.tabs.sendMessage(tab.id, {
      type: "TTD_SHOW_TOAST",
      text: "⚠️ Save a pilgrim profile in the extension popup first!"
    }).catch(() => {});
    return;
  }

  let resp = null;
  const isExtPage = (tab.url || "").startsWith("chrome-extension://");

  if (!isExtPage) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        world: "MAIN",
        files: ["main_world_fill.js"]
      });
      const res = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        world: "MAIN",
        func: (r) => window.__ttdFillMainWorld ? window.__ttdFillMainWorld(r) : null,
        args: [rows]
      });
      resp = res?.[0]?.result || null;
    } catch { }
  }

  if (resp && resp.diagnostics) {
    chrome.tabs.sendMessage(tab.id, {
      type: resp.success ? "TTD_SHOW_TOAST" : "TTD_TOGGLE_DOCK",
      profiles: rows,
      text: resp.success
        ? `✓ Autofill verified ${resp.diagnostics.fieldsVerified} fields!`
        : "⚠️ Some fields need check — Rapid Paste Dock opened."
    }).catch(() => {});
    return;
  }

  chrome.tabs.sendMessage(tab.id, {
    type: "TTD_FILL_V3",
    profiles: rows
  }).catch(() => {});
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;

  if (info.menuItemId === "ttd-autofill-action") {
    await triggerAutofillInTab(tab);
  } else if (info.menuItemId === "ttd-toggle-dock") {
    const rows = await getStoredPilgrimRows();
    chrome.tabs.sendMessage(tab.id, {
      type: "TTD_TOGGLE_DOCK",
      profiles: rows
    }).catch(() => {});
  } else if (info.menuItemId === "ttd-copy-next") {
    chrome.tabs.sendMessage(tab.id, {
      type: "TTD_RAPID_ADVANCE"
    }).catch(() => {});
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  if (command === "autofill-action") {
    await triggerAutofillInTab(tab);
  } else if (command === "toggle-dock") {
    const rows = await getStoredPilgrimRows();
    chrome.tabs.sendMessage(tab.id, {
      type: "TTD_TOGGLE_DOCK",
      profiles: rows
    }).catch(() => {});
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "TTD_BG_GET_ROWS") {
    getStoredPilgrimRows().then(rows => sendResponse({ rows }));
    return true;
  }
});
