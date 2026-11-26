// Offline Practice Simulator Controls (loaded externally to comply with MV3 CSP)
document.addEventListener("DOMContentLoaded", () => {
  const clearBtn = document.getElementById("btnClear");
  const arjithaBtn = document.getElementById("btnArjitha");
  const classicBtn = document.getElementById("btnClassic");
  const practiceFillBtn = document.getElementById("btnPracticeFill");
  const practiceDockBtn = document.getElementById("btnPracticeDock");
  const pasteBlockBtn = document.getElementById("btnTogglePasteBlock");

  const getPracticeRows = () => new Promise((resolve) => {
    if (typeof chrome !== "undefined" && chrome?.storage?.local) {
      chrome.storage.local.get(["profiles", "selectedProfiles", "pilgrimCount"], (res) => {
        const allProfiles = res.profiles || [];
        const count = parseInt(res.pilgrimCount || "2", 10);
        const selected = res.selectedProfiles || [];
        const rows = [];
        for (let i = 0; i < count; i++) {
          const id = selected[i] || (allProfiles[i] ? allProfiles[i].id : allProfiles[0]?.id);
          const p = allProfiles.find(x => x.id === id) || allProfiles[i] || allProfiles[0] || null;
          if (p) rows.push(p);
        }
        resolve(rows.length ? rows : allProfiles);
      });
    } else {
      resolve([]);
    }
  });

  clearBtn?.addEventListener("click", () => {
    document.querySelectorAll("input, select").forEach(el => {
      if (el.id !== "country") el.value = "";
    });
  });

  arjithaBtn?.addEventListener("click", () => {
    arjithaBtn.classList.add("active");
    classicBtn?.classList.remove("active");
    document.querySelectorAll("input[name='fname']").forEach(el => el.name = "name");
    document.querySelectorAll("input[name='idProofNumber']").forEach(el => el.name = "idNumber");
  });

  classicBtn?.addEventListener("click", () => {
    classicBtn.classList.add("active");
    arjithaBtn?.classList.remove("active");
    document.querySelectorAll("input[name='name']").forEach(el => el.name = "fname");
    document.querySelectorAll("input[name='idNumber']").forEach(el => el.name = "idProofNumber");
  });

  practiceFillBtn?.addEventListener("click", async () => {
    const rows = await getPracticeRows();
    if (window.__TTD_ENGINE__?.run1ClickAutofill) {
      await window.__TTD_ENGINE__.run1ClickAutofill(rows);
    }
  });

  practiceDockBtn?.addEventListener("click", async () => {
    const rows = await getPracticeRows();
    if (window.__TTD_ENGINE__?.initRapidQueue && rows.length) {
      window.__TTD_ENGINE__.initRapidQueue(rows);
    }
    if (window.__TTD_ENGINE__?.toggleDock) {
      window.__TTD_ENGINE__.toggleDock();
    }
  });

  let pasteBlocked = false;
  let noticeEl = null;

  const showPasteBlockedNotice = () => {
    if (!noticeEl) {
      noticeEl = document.createElement("div");
      noticeEl.id = "pasteBlockedNotice";
      noticeEl.style.cssText = "position:fixed;top:16px;right:16px;z-index:2147483645;background:#fef3c7;border:1px solid #d97706;color:#92400e;padding:10px 14px;border-radius:8px;font:600 12px -apple-system,sans-serif;box-shadow:0 4px 12px rgba(0,0,0,0.12);";
      document.body.appendChild(noticeEl);
    }
    noticeEl.textContent = "⚠️ Paste blocked on this field (simulating TTD Srivani anti-paste). Use Mode 3: Type Assist!";
    noticeEl.style.display = "block";
    clearTimeout(noticeEl._t);
    noticeEl._t = setTimeout(() => { noticeEl.style.display = "none"; }, 3000);
  };

  document.querySelectorAll("input").forEach(el => {
    el.addEventListener("paste", (e) => {
      if (pasteBlocked) {
        e.preventDefault();
        e.stopImmediatePropagation();
        showPasteBlockedNotice();
      }
    }, true);
  });

  pasteBlockBtn?.addEventListener("click", function () {
    pasteBlocked = !pasteBlocked;
    if (pasteBlocked) {
      this.textContent = "🔒 Paste Blocking: ACTIVE (Ctrl+V blocked)";
      this.style.background = "#fef3c7";
      this.style.borderColor = "#d97706";
      this.style.color = "#92400e";
    } else {
      this.textContent = "🔒 Simulate Paste Blocking (Off)";
      this.style.background = "#fff";
      this.style.borderColor = "#f59e0b";
      this.style.color = "#b45309";
    }
  });
});
