const $ = id => document.getElementById(id);
const keys = ["name", "age", "gender", "defaultId", "idNumber", "email", "mobile", "gothram", "address", "city", "state", "country", "pincode"];
const norm = s => String(s || "").replace(/\*/g, "").replace(/\s+/g, " ").trim().toLowerCase();
let profiles = [], selectedId = "", selectedProfiles = [];

const blank = () => ({
    id: crypto.randomUUID(),
    name: "",
    age: "",
    gender: "Male",
    defaultId: "Aadhaar Card",
    idNumber: "",
    email: "",
    mobile: "",
    gothram: "",
    address: "",
    city: "",
    state: "",
    country: "India",
    pincode: ""
});

function fromOld(p) {
    if (!p || typeof p !== "object") return blank();
    return {
        id: p.id || crypto.randomUUID(),
        name: String(p.name || p.fname || p.fullName || "").trim(),
        age: String(p.age || "").trim(),
        gender: String(p.gender || "Male").trim(),
        defaultId: String(p.defaultId || p.idType || p.photoIdType || "Aadhaar Card").trim(),
        idNumber: String(p.idNumber || p.idProofNumber || p.aadhar || p.aadhaar || p.passport || "").trim(),
        email: String(p.email || p.emailId || "").trim(),
        mobile: String(p.mobile || p.mobileNumber || p.phone || "").trim(),
        gothram: String(p.gothram || p.gotram || p.gotra || "").trim(),
        address: String(p.address || p.addressLine1 || p.address1 || "").trim(),
        city: String(p.city || "").trim(),
        state: String(p.state || "").trim(),
        country: String(p.country || "India").trim(),
        pincode: String(p.pincode || p.pinCode || "").trim()
    };
}

function current() {
    const p = { id: selectedId || crypto.randomUUID() };
    for (const k of keys) {
        p[k] = $(k) ? $(k).value.trim() : "";
    }
    return p;
}

function show(p) {
    for (const k of keys) {
        if (!$(k)) continue;
        $(k).value = p?.[k] ?? (k === "country" ? "India" : k === "gender" ? "Male" : k === "defaultId" ? "Aadhaar Card" : "");
    }
}

function renderProfiles() {
    const sel = $("profileSelect");
    sel.replaceChildren();
    profiles.forEach(p => {
        const o = document.createElement("option");
        o.value = p.id;
        o.textContent = p.name ? `${p.name} (${p.age || "?"}y, ${p.defaultId})` : "(Unnamed profile)";
        sel.append(o);
    });
    if (!profiles.length) {
        const o = document.createElement("option");
        o.value = "";
        o.textContent = "No saved profiles — click New profile";
        sel.append(o);
    }
    if (!profiles.some(p => p.id === selectedId)) {
        selectedId = profiles[0]?.id || "";
    }
    sel.value = selectedId;
    show(profiles.find(p => p.id === selectedId) || blank());
    renderChoices();
}

async function persistSelections() {
    const count = $("count") ? $("count").value : "1";
    await chrome.storage.local.set({
        pilgrimCount: count,
        selectedProfiles
    });
}

function renderChoices() {
    const wrap = $("profileChoices");
    wrap.replaceChildren();
    const count = Number($("count").value) || 1;
    if (!profiles.length) {
        wrap.textContent = "Save at least one profile below to assign pilgrims.";
        return;
    }
    for (let i = 0; i < count; i++) {
        const rowBox = document.createElement("div");
        rowBox.className = "pilgrim-row-box";

        const tag = document.createElement("span");
        tag.className = "pilgrim-row-tag";
        tag.textContent = `Pilgrim ${i + 1}:`;

        const select = document.createElement("select");
        select.dataset.row = String(i);
        profiles.forEach(p => {
            const o = document.createElement("option");
            o.value = p.id;
            o.textContent = `${p.name || "Unnamed"} (${p.age ? `${p.age}y` : "?"}, ${p.gender || "M"}, ${p.defaultId || "ID"})`;
            select.append(o);
        });

        // Restore saved assignment if valid, else i-th profile or first profile
        const existingVal = selectedProfiles[i];
        if (existingVal && profiles.some(p => p.id === existingVal)) {
            select.value = existingVal;
        } else {
            select.value = profiles[i]?.id || profiles[0].id;
        }
        selectedProfiles[i] = select.value;

        select.addEventListener("change", () => {
            selectedProfiles[i] = select.value;
            persistSelections();
        });

        rowBox.append(tag, select);
        wrap.append(rowBox);
    }
}

async function persist() {
    const count = $("count") ? $("count").value : "1";
    await chrome.storage.local.set({
        profiles,
        selectedId,
        pilgrimCount: count,
        selectedProfiles
    });
}

function setStatus(text, type = "normal") {
    const el = $("status");
    el.textContent = text;
    el.className = "hint";
    if (type === "connected") el.classList.add("status-connected");
    else if (type === "warn") el.classList.add("status-warn");
    else if (type === "err") el.classList.add("status-err");
}

function checkTtdUrl(urlStr) {
    if (!urlStr || urlStr.includes("popup.html")) return { isTtd: false, isPilgrim: false, isLocalTest: false, path: "" };
    try {
        const u = new URL(urlStr);
        if (u.pathname.includes("popup.html")) return { isTtd: false, isPilgrim: false, isLocalTest: false, path: "" };
        const isLocalTest = u.pathname.includes("test_page") || u.hostname === "localhost" || (u.protocol === "chrome-extension:" && u.pathname.includes("test_page"));
        const isTtd = u.hostname === "ttdevasthanams.ap.gov.in" || u.hostname.endsWith(".ttdevasthanams.ap.gov.in") || isLocalTest;
        const full = (u.pathname + u.search + u.hash).toLowerCase();
        // Supports all TTD booking types: Special Entry Darshan, Arjitha Seva, Virtual Seva, Angapradakshinam, Srivani, Dip, etc.
        const isPilgrim = isLocalTest || (isTtd && (
            full.includes("pilgrim") ||
            full.includes("seva") ||
            full.includes("darshan") ||
            full.includes("sed") ||
            full.includes("anga") ||
            full.includes("virtual") ||
            full.includes("slot") ||
            full.includes("book") ||
            full.includes("dip") ||
            full.includes("srivani") ||
            full.includes("accommodation") ||
            u.pathname.length > 1
        ));
        return { isTtd, isPilgrim, isLocalTest, path: u.pathname + u.search + u.hash };
    } catch {
        return { isTtd: false, isPilgrim: false, isLocalTest: false, path: "" };
    }
}

function sendMessageWithTimeout(tabId, message, timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
        let completed = false;
        const timer = setTimeout(() => {
            if (!completed) {
                completed = true;
                reject(new Error(`Communication timeout after ${timeoutMs}ms`));
            }
        }, timeoutMs);

        chrome.tabs.sendMessage(tabId, message, resp => {
            if (completed) return;
            completed = true;
            clearTimeout(timer);
            if (chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
            } else {
                resolve(resp);
            }
        });
    });
}

async function ensureContentScript(tabId, tabUrl = "") {
    if (tabUrl.startsWith("chrome-extension://")) {
        return { ok: true, data: { status: "PONG" } };
    }
    // 1. Try ping
    try {
        const resp = await sendMessageWithTimeout(tabId, { type: "TTD_PING" }, 600);
        if (resp?.status === "PONG") return { ok: true, data: resp };
    } catch (e) {
        // Ping failed; content script is not running yet
    }

    // 2. Programmatically inject content.js via chrome.scripting
    try {
        await chrome.scripting.executeScript({
            target: { tabId },
            files: ["content.js"]
        });
        // Brief settle time
        await new Promise(r => setTimeout(r, 120));
        const resp = await sendMessageWithTimeout(tabId, { type: "TTD_PING" }, 1200);
        return { ok: resp?.status === "PONG", data: resp };
    } catch (err) {
        return { ok: false, error: err.message };
    }
}

async function getTtdTab() {
    try {
        const allTabs = await chrome.tabs.query({});
        const validTabs = allTabs.filter(t => {
            const url = t.url || t.pendingUrl || "";
            if (url.includes("popup.html")) return false;
            return checkTtdUrl(url).isTtd;
        });

        if (!validTabs.length) return null;

        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const curWinId = activeTab?.windowId;
        const isLive = t => !checkTtdUrl(t.url || t.pendingUrl || "").isLocalTest;

        // 1. Active matching tab in the current window
        return validTabs.find(t => t.active && t.windowId === curWinId) ||
            // 2. Live TTD portal tab in current window (or active in another window)
            validTabs.find(t => t.active && isLive(t)) ||
            validTabs.find(t => t.windowId === curWinId && isLive(t)) ||
            validTabs.find(t => isLive(t)) ||
            // 3. Active test simulator tab or most recently opened matching tab
            validTabs.find(t => t.active) ||
            validTabs.slice().reverse().find(t => t.windowId === curWinId) ||
            validTabs[validTabs.length - 1];
    } catch {
        return null;
    }
}

async function checkTabStatus() {
    try {
        const tab = await getTtdTab();
        if (!tab) {
            setStatus("No active Chrome tab detected. Open ttdevasthanams.ap.gov.in to autofill.", "warn");
            return null;
        }
        const urlCheck = checkTtdUrl(tab.url || tab.pendingUrl);
        if (!urlCheck.isTtd) {
            setStatus("Active tab is not TTD. Open ttdevasthanams.ap.gov.in/pilgrim-details to autofill.", "warn");
            return { tab, urlCheck, ready: false };
        }
        if (!urlCheck.isPilgrim) {
            setStatus(`Connected to TTD, but on: ${urlCheck.path || "/"}\nPlease navigate to the Pilgrim Details step.`, "warn");
            return { tab, urlCheck, ready: false };
        }

        // Tab is on TTD pilgrim-details! Verify content script connection:
        const conn = await ensureContentScript(tab.id);
        if (conn.ok) {
            const rowsMsg = conn.data?.rowsDetected ? ` (${conn.data.rowsDetected} row(s) detected)` : "";
            setStatus(`Ready: Connected to TTD Pilgrim Details${rowsMsg}. Click Autofill pilgrims.`, "connected");
            return { tab, urlCheck, ready: true, pingData: conn.data };
        } else {
            setStatus("Connected to page, but script failed to attach. Please refresh the TTD tab.", "warn");
            return { tab, urlCheck, ready: false };
        }
    } catch (err) {
        setStatus("Tab detection notice: " + err.message, "warn");
        return null;
    }
}

function showDiagnostics(diag) {
    const card = $("diagCard");
    const badge = $("diagSummaryBadge");
    const details = $("diagDetails");

    if (!diag) {
        card.style.display = "none";
        return;
    }

    card.style.display = "block";
    if (diag.allSucceeded) {
        badge.className = "badge badge-ok";
        badge.textContent = "All Verified";
    } else {
        badge.className = "badge badge-err";
        badge.textContent = "Check Below";
    }

    let text = `Tab URL Match: ${diag.urlMatch ? "Yes" : "No"}\n`;
    text += `Engine: Connected (v3.4.0 Multi-Mode)\n`;
    text += `Pilgrim Rows on Page: ${diag.rowsDetected ?? "?"}\n`;
    text += `Pilgrim Rows Requested: ${diag.rowsRequested ?? "?"}\n`;
    text += `Fields Verified: ${diag.fieldsVerified ?? 0}\n`;

    if (diag.rowSummaries?.length) {
        text += "\n--- Pilgrim Rows ---\n";
        diag.rowSummaries.forEach(r => {
            text += `Row ${r.row} (${r.name}):\n`;
            text += `  • Name: ${r.fields?.name ? "Verified" : "Check field"}\n`;
            text += `  • Age: ${r.fields?.age ? "Verified" : "Check field"}\n`;
            text += `  • Gender: ${r.fields?.gender ? `Verified (${r.fields.gender})` : "Check field"}\n`;
            text += `  • ID Proof: ${r.fields?.idProof ? `Verified (${r.fields.idProof})` : "Check field"}\n`;
            text += `  • ID Number: ${r.fields?.idNumber ? "Verified" : "Check field"}\n`;
            if (r.errors?.length) {
                text += `  ⚠️ Notice: ${r.errors.join("; ")}\n`;
            }
        });
    }

    if (diag.generalFields) {
        const rendered = Object.entries(diag.generalFields).filter(([k, v]) => v.reason !== "Field not rendered on page");
        text += "\n--- General Details ---\n";
        if (rendered.length > 0) {
            for (const [k, v] of rendered) {
                text += `  • ${k}: ${v.verified ? "Verified" : v.reason || "Skipped"}\n`;
            }
        } else {
            text += "  • Contact/Address fields are not requested on this SED booking step.\n";
        }
    }

    if (diag.unfilledErrors?.length) {
        text += "\n--- Specific Warnings ---\n";
        diag.unfilledErrors.forEach(e => text += `  • ${e}\n`);
    }

    details.textContent = text;
}

function copySelectedProfilesToClipboard(rows) {
    if (!rows || !rows.length) return;
    let text = "=== TTD Pilgrim Details ===\n\n";
    rows.forEach((p, i) => {
        text += `--- Pilgrim ${i + 1} ---\n`;
        text += `Name: ${p.name || ""}\n`;
        text += `Age: ${p.age || ""}\n`;
        text += `Gender: ${p.gender || "Male"}\n`;
        text += `Photo ID Proof: ${p.defaultId || "Aadhaar Card"}\n`;
        text += `Photo ID Number: ${p.idNumber || ""}\n\n`;
    });

    const p0 = rows[0];
    text += "--- General Details ---\n";
    text += `Email: ${p0.email || ""}\n`;
    if (p0.mobile) text += `Mobile: ${p0.mobile}\n`;
    if (p0.gothram) text += `Gothram: ${p0.gothram}\n`;
    if (p0.address) text += `Address: ${p0.address}\n`;
    text += `City: ${p0.city || ""}\n`;
    text += `State: ${p0.state || ""}\n`;
    text += `Country: ${p0.country || "India"}\n`;
    text += `Pincode: ${p0.pincode || ""}\n`;

    navigator.clipboard.writeText(text).then(() => {
        setStatus("Details copied to clipboard! You can paste any value manually if needed.", "connected");
    }).catch(err => {
        setStatus("Copy failed: " + err.message, "err");
    });
}

// Event Listeners
$("profileSelect").addEventListener("change", () => {
    selectedId = $("profileSelect").value;
    show(profiles.find(p => p.id === selectedId));
});

$("new").addEventListener("click", () => {
    const p = blank();
    profiles.push(p);
    selectedId = p.id;
    persist().then(() => {
        renderProfiles();
        $("name")?.focus();
        setStatus("New profile created. Enter details and click Save profile.");
    });
});

$("delete").addEventListener("click", async () => {
    if (!selectedId) return;
    profiles = profiles.filter(p => p.id !== selectedId);
    selectedId = profiles[0]?.id || "";
    selectedProfiles = selectedProfiles.filter(id => profiles.some(p => p.id === id));
    await persist();
    renderProfiles();
    setStatus("Profile deleted locally in Chrome.");
});

$("save").addEventListener("click", async () => {
    const p = current();
    if (!p.name) {
        setStatus("Please enter a name before saving.", "warn");
        return;
    }
    const idx = profiles.findIndex(x => x.id === selectedId);
    if (idx >= 0) profiles[idx] = p;
    else profiles.push(p);
    selectedId = p.id;
    await persist();
    renderProfiles();
    if (p.defaultId === "Aadhaar Card" && p.idNumber) {
        const cleanDigits = p.idNumber.replace(/\D/g, "");
        if (cleanDigits.length !== 12) {
            setStatus(`Notice: Aadhaar for "${p.name}" has ${cleanDigits.length} digits. Aadhaar must be exactly 12 digits.`, "warn");
        } else {
            setStatus(`Profile "${p.name}" saved locally.`, "connected");
        }
    } else {
        setStatus(`Profile "${p.name}" saved locally.`, "connected");
    }
});

$("count").addEventListener("change", () => {
    renderChoices();
    persistSelections();
});

$("exportBtn").addEventListener("click", () => {
    if (!profiles.length) {
        setStatus("No profiles available to export.", "warn");
        return;
    }
    const clean = profiles.map(p => ({
        name: p.name || "",
        age: p.age || "",
        gender: p.gender || "Male",
        defaultId: p.defaultId || "Aadhaar Card",
        idNumber: p.idNumber || "",
        email: p.email || "",
        mobile: p.mobile || "",
        gothram: p.gothram || "",
        address: p.address || "",
        city: p.city || "",
        state: p.state || "",
        country: p.country || "India",
        pincode: p.pincode || ""
    }));
    const blob = new Blob([JSON.stringify(clean, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ttd_pilgrim_profiles_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus(`Exported ${clean.length} profile(s) to JSON.`, "connected");
});

$("importBtn").addEventListener("click", () => $("file").click());

$("file").addEventListener("change", async e => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
        const raw = await f.text();
        const data = JSON.parse(raw);
        if (!Array.isArray(data)) throw new Error("Expected an array of profile objects in JSON.");
        const imported = data.map(fromOld).filter(p => p.name || p.idNumber);
        if (!imported.length) throw new Error("No valid profiles with names found in JSON.");
        profiles.push(...imported);
        selectedId = imported[0]?.id || selectedId;
        await persist();
        renderProfiles();
        setStatus(`Imported ${imported.length} profile(s). Check and save any edits.`, "connected");
    } catch (err) {
        setStatus("Import error: " + err.message, "err");
    }
    e.target.value = "";
});

async function runMainWorldAutofill(tabId, rows) {
    await chrome.scripting.executeScript({
        target: { tabId },
        world: "MAIN",
        files: ["main_world_fill.js"]
    });
    const execResults = await chrome.scripting.executeScript({
        target: { tabId },
        world: "MAIN",
        func: (pilgrims) => window.__ttdFillMainWorld ? window.__ttdFillMainWorld(pilgrims) : null,
        args: [rows]
    });
    return execResults?.[0]?.result || null;
}

async function executeAutofill() {
    // Auto-save current form if name is filled
    const curr = current();
    if (curr.name) {
        const idx = profiles.findIndex(x => x.id === selectedId);
        if (idx >= 0) profiles[idx] = curr;
        else profiles.push(curr);
        selectedId = curr.id;
        await persist();
    }

    const rows = [...$("profileChoices").querySelectorAll("select[data-row]")]
        .map(s => profiles.find(p => p.id === s.value))
        .filter(Boolean);

    if (!rows.length) {
        setStatus("Create and select profiles above before autofilling.", "warn");
        return;
    }

    // Validate Aadhaar numbers before autofill
    for (const p of rows) {
        const proof = norm(p.defaultId || "Aadhaar Card");
        if (proof.includes("aadha") && p.idNumber) {
            const digits = p.idNumber.replace(/\D/g, "");
            if (digits.length !== 12) {
                setStatus(`Warning: Aadhaar for "${p.name}" has ${digits.length} digits. Aadhaar must be exactly 12 digits.`, "warn");
            }
        }
    }

    setStatus("Checking TTD page and preparing autofill...", "normal");

    const tab = await getTtdTab();
    if (!tab) {
        setStatus("No active TTD tab found. Open ttdevasthanams.ap.gov.in or click '🧪 Test Form', then try again.", "err");
        return;
    }

    const urlCheck = checkTtdUrl(tab.url || tab.pendingUrl);
    if (!urlCheck.isTtd && !urlCheck.isLocalTest) {
        setStatus("Active tab is not TTD or Test Simulator. Open TTD booking tab or click '🧪 Test Form' above, then try again.", "err");
        return;
    }
    if (!urlCheck.isPilgrim && !urlCheck.isLocalTest) {
        setStatus(`Note: Current path is ${urlCheck.path || "/"}. Proceeding with autofill on visible fields...`, "normal");
    }

    // Activate target tab when invoked from a tab or pinned window to avoid Chrome timer throttling
    const isWindow = new URLSearchParams(window.location.search).get("mode") === "window";
    const selfTab = await chrome.tabs.getCurrent().catch(() => null);
    if ((isWindow || selfTab) && !tab.active) {
        try { await chrome.tabs.update(tab.id, { active: true }); } catch { }
    }

    // Ensure content script is running
    const conn = await ensureContentScript(tab.id, tab.url || "");
    if (!conn.ok) {
        setStatus("Could not establish communication with TTD tab. Please refresh the TTD page and retry.", "err");
        $("retryBtn").style.display = "inline-block";
        $("copyFallbackBtn").style.display = "inline-block";
        return;
    }

    setStatus("Autofilling form fields and verifying...", "normal");

    try {
        let resp = null;
        const isLocalExt = (tab.url || "").startsWith("chrome-extension://");

        if (isLocalExt) {
            // STRATEGY FOR LOCAL SIMULATOR TAB: Use direct storage bus with promise listener
            const resultPromise = new Promise((resolve) => {
                const listener = (changes, area) => {
                    if (area === "local" && changes.ttd_last_result?.newValue) {
                        chrome.storage.onChanged.removeListener(listener);
                        resolve(changes.ttd_last_result.newValue);
                    }
                };
                chrome.storage.onChanged.addListener(listener);
                setTimeout(() => {
                    chrome.storage.onChanged.removeListener(listener);
                    resolve(null);
                }, 10000);
            });

            await chrome.storage.local.set({
                ttd_action: { type: "TTD_FILL_V3", profiles: rows, ts: Date.now() }
            });

            resp = await resultPromise;
        } else {
            // PRIMARY STRATEGY FOR LIVE WEB: Direct Main World Execution via chrome.scripting.executeScript
            try {
                resp = await Promise.race([
                    runMainWorldAutofill(tab.id, rows),
                    new Promise((_, reject) => setTimeout(() => reject(new Error("executeScript timeout")), 10000))
                ]);
            } catch (scriptErr) {
                console.warn("Main world executeScript notice:", scriptErr);
            }

            // FALLBACK STRATEGY: If direct main world execution was not available, use content script
            if (!resp || !resp.diagnostics) {
                resp = await sendMessageWithTimeout(tab.id, {
                    type: "TTD_FILL_V3",
                    profiles: rows
                }, 15000);
            }
        }

        if (resp?.diagnostics) {
            showDiagnostics(resp.diagnostics);
        }

        if (resp?.success) {
            setStatus(resp.message || "Autofill verified! Review all fields before proceeding.", "connected");
            $("retryBtn").style.display = "none";
            $("copyFallbackBtn").style.display = "inline-block";
            const warnCard = $("fallbackNoticeCard");
            if (warnCard) warnCard.style.display = "none";
        } else {
            setStatus(resp?.message || "Autofill attempted. Some fields could not be verified; review below.", "warn");
            $("retryBtn").style.display = "inline-block";
            $("copyFallbackBtn").style.display = "inline-block";

            // Show Fallback Notice Card suggesting Rapid Paste Mode
            const warnCard = $("fallbackNoticeCard");
            const warnText = $("fallbackNoticeText");
            if (warnCard && warnText) {
                warnCard.style.display = "block";
                const errList = resp?.diagnostics?.unfilledErrors?.length 
                    ? resp.diagnostics.unfilledErrors.map(e => `• ${e}`).join("<br>")
                    : "• Aadhaar or dropdown fields were not retained by TTD's React state.";
                warnText.innerHTML = `<b>Fields needing check:</b><br>${errList}<br><br>` +
                    `💡 <b>Tip:</b> Click <b>Open Rapid Paste Dock</b> below to paste directly on the TTD page using Ctrl+V (works 100% reliably).`;
            }
        }
    } catch (err) {
        setStatus("Autofill communication error: " + err.message + "\nTry clicking Retry or use Copy details.", "err");
        $("retryBtn").style.display = "inline-block";
        $("copyFallbackBtn").style.display = "inline-block";
    }
}

// -------------------------------------------------------------
// MODULE 2: RAPID PASTE DOCK TRIGGER
// -------------------------------------------------------------
async function openRapidDockOnPage() {
    const rows = [...$("profileChoices").querySelectorAll("select[data-row]")]
        .map(s => profiles.find(p => p.id === s.value))
        .filter(Boolean);
    const targetRows = rows.length ? rows : profiles.slice(0, parseInt($("count")?.value || "1", 10));

    const tab = await getTtdTab();
    if (!tab) {
        setStatus("No active TTD tab detected. Open ttdevasthanams.ap.gov.in or click '🧪 Test Form'.", "warn");
        return;
    }

    if (tab.url?.startsWith("chrome-extension://")) {
        await chrome.storage.local.set({
            ttd_action: { type: "TTD_TOGGLE_DOCK", profiles: targetRows, ts: Date.now() }
        });
        setStatus("📋 Rapid Paste Dock is now open on the page! Click any field or press Ctrl+V.", "connected");
        chrome.tabs.update(tab.id, { active: true });
        return;
    }

    await ensureContentScript(tab.id, tab.url || "");
    chrome.tabs.sendMessage(tab.id, {
        type: "TTD_TOGGLE_DOCK",
        profiles: targetRows
    }, (res) => {
        if (chrome.runtime.lastError) {
            setStatus("Could not open in-page dock. Please refresh the page and try again.", "err");
        } else {
            setStatus("📋 Rapid Paste Dock is now open on the TTD page! Click any field or press Ctrl+V.", "connected");
            chrome.tabs.update(tab.id, { active: true });
        }
    });
}

// -------------------------------------------------------------
// MODULE 3: TYPE ASSIST VIEW (4-Digit Grouped Aadhaar)
// -------------------------------------------------------------
function toggleTypeAssistCard() {
    const card = $("typeAssistCard");
    if (!card) return;

    if (card.style.display === "block") {
        card.style.display = "none";
        return;
    }

    const rows = [...$("profileChoices").querySelectorAll("select[data-row]")]
        .map(s => profiles.find(p => p.id === s.value))
        .filter(Boolean);
    const targetRows = rows.length ? rows : profiles.slice(0, parseInt($("count")?.value || "1", 10));

    const list = $("typeAssistList");
    if (!list) return;

    let html = "";
    targetRows.forEach((p, idx) => {
        const isAadhaar = norm(p.defaultId || "Aadhaar Card").includes("aadha");
        const raw = String(p.idNumber || "").replace(/\D/g, "");
        const g1 = raw.slice(0, 4) || "XXXX";
        const g2 = raw.slice(4, 8) || "XXXX";
        const g3 = raw.slice(8, 12) || "XXXX";

        html += `
            <div style="background:#ffffff;border:1px solid #fed7aa;border-radius:8px;padding:8px 10px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                    <span style="font-weight:700;font-size:12px;color:#1e293b;">P${idx + 1}: ${p.name || "Pilgrim " + (idx + 1)} (${p.age || "?"}y, ${p.gender || "Male"})</span>
                    <span style="font-size:10.5px;color:#64748b;">${p.defaultId || "Aadhaar Card"}</span>
                </div>
        `;

        if (isAadhaar) {
            html += `
                <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px;">
                    <span class="aadhaar-chip">${g1}</span>
                    <span class="aadhaar-chip">${g2}</span>
                    <span class="aadhaar-chip">${g3}</span>
                    <button type="button" class="secondary" style="height:26px;font-size:10px;padding:0 8px;margin-left:auto;" data-copy-text="${raw}">
                        Copy 12-Digits
                    </button>
                </div>
            `;
        } else {
            html += `
                <div style="display:flex;gap:6px;align-items:center;">
                    <span class="aadhaar-chip" style="font-family:inherit;">${p.idNumber || "No ID"}</span>
                    <button type="button" class="secondary" style="height:26px;font-size:10px;padding:0 8px;margin-left:auto;" data-copy-text="${p.idNumber || ""}">
                        Copy
                    </button>
                </div>
            `;
        }

        html += `</div>`;
    });

    list.innerHTML = html;

    list.querySelectorAll("[data-copy-text]").forEach(btn => {
        btn.addEventListener("click", () => {
            const txt = btn.getAttribute("data-copy-text");
            if (txt) {
                navigator.clipboard.writeText(txt).then(() => {
                    btn.textContent = "✓ Copied!";
                    setTimeout(() => { btn.textContent = "Copy 12-Digits"; }, 1500);
                });
            }
        });
    });

    card.style.display = "block";
}

$("fill").addEventListener("click", executeAutofill);
$("retryBtn").addEventListener("click", executeAutofill);
$("openDockBtn")?.addEventListener("click", openRapidDockOnPage);
$("launchDockFromWarnBtn")?.addEventListener("click", openRapidDockOnPage);
$("typeAssistBtn")?.addEventListener("click", toggleTypeAssistCard);
$("copyFallbackBtn").addEventListener("click", () => {
    const rows = [...$("profileChoices").querySelectorAll("select[data-row]")]
        .map(s => profiles.find(p => p.id === s.value))
        .filter(Boolean);
    copySelectedProfilesToClipboard(rows.length ? rows : profiles);
});

$("testPageBtn")?.addEventListener("click", () => {
    chrome.tabs.create({ url: chrome.runtime.getURL("test_page.html") });
});

$("reloadExtBtn")?.addEventListener("click", () => {
    chrome.runtime.reload();
});

$("popoutBtn")?.addEventListener("click", async () => {
    const isWindow = new URLSearchParams(window.location.search).get("mode") === "window";
    if (isWindow) {
        return;
    }
    await chrome.windows.create({
        url: chrome.runtime.getURL("popup.html?mode=window"),
        type: "popup",
        width: 440,
        height: 720,
        top: 80,
        left: 80
    });
    window.close();
});

// Init
(async () => {
    // Check if running in standalone popout window mode
    const isWindow = new URLSearchParams(window.location.search).get("mode") === "window";
    if (isWindow) {
        document.body.classList.add("window-mode");
        const popBtn = $("popoutBtn");
        if (popBtn) {
            popBtn.innerHTML = `
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>
              <span>Pinned</span>`;
            popBtn.title = "Running in persistent window mode. This window stays open when clicking on the page.";
            popBtn.style.background = "#e0e7ff";
            popBtn.style.color = "#3730a3";
            popBtn.style.borderColor = "#c7d2fe";
        }
    }

    const data = await chrome.storage.local.get(["profiles", "pilgrimCount", "selectedProfiles", "selectedId"]);
    profiles = (data.profiles || []).map(p => ({ ...blank(), ...p, id: p.id || crypto.randomUUID() }));

    if (data.pilgrimCount && $("count")) {
        $("count").value = String(data.pilgrimCount);
    }
    if (Array.isArray(data.selectedProfiles)) {
        selectedProfiles = data.selectedProfiles;
    }

    selectedId = data.selectedId && profiles.some(p => p.id === data.selectedId)
        ? data.selectedId
        : (profiles[0]?.id || "");

    renderProfiles();
    await checkTabStatus();
})();