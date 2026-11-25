// TTD Pilgrim Autofill - Background Service Worker (v3.4.0)
// Manages Context Menus, Keyboard Shortcuts, and Relay for Multi-Mode Assistant.
// 100% Local Storage - Zero external telemetry - Never auto-submits forms.

chrome.runtime.onInstalled.addListener(() => {
  // Initialize Context Menus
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

// Helper to fetch active profiles from chrome.storage.local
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

// Context Menu Click Dispatcher
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;

  if (info.menuItemId === "ttd-autofill-action") {
    const rows = await getStoredPilgrimRows();
    chrome.tabs.sendMessage(tab.id, {
      type: "TTD_FILL_V3",
      profiles: rows
    }).catch(() => {});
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

// Keyboard Command Shortcuts
chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;

  if (command === "autofill-action") {
    const rows = await getStoredPilgrimRows();
    chrome.tabs.sendMessage(tab.id, {
      type: "TTD_FILL_V3",
      profiles: rows
    }).catch(() => {});
  } else if (command === "toggle-dock") {
    const rows = await getStoredPilgrimRows();
    chrome.tabs.sendMessage(tab.id, {
      type: "TTD_TOGGLE_DOCK",
      profiles: rows
    }).catch(() => {});
  }
});

// Internal Message Router
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "TTD_BG_GET_ROWS") {
    getStoredPilgrimRows().then(rows => sendResponse({ rows }));
    return true;
  }
});
