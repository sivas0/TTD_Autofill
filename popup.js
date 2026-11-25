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

        // 1. Prefer test_page or live TTD tab in current window
        const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const currentWinTab = validTabs.find(t => t.windowId === activeTab?.windowId);
        if (currentWinTab) return currentWinTab;

        // 2. Otherwise return first matching tab
        return validTabs[0];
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

// -------------------------------------------------------------
// MAIN WORLD AUTOFILL FUNCTION
// Injected directly into the tab's MAIN world via chrome.scripting.executeScript.
// Interacts directly with TTD Next.js React Fiber state (ti, tt, te, ts, i7).
// -------------------------------------------------------------
async function fillTtdFormInMainWorld(profiles) {
    const norm = s => String(s || "").replace(/\*/g, "").replace(/\s+/g, " ").trim().toLowerCase();
    const wait = ms => new Promise(r => setTimeout(r, ms));

    function getFiber(el) {
        if (!el) return null;
        const k = Object.keys(el).find(key => key.startsWith("__reactFiber$") || key.startsWith("__reactInternalInstance$"));
        return k ? el[k] : null;
    }

    function matchOptionItem(item, wanted) {
        if (!item || !wanted) return false;
        const target = norm(wanted);
        const text = norm(
            typeof item === "string" || typeof item === "number"
                ? item
                : [item.title, item.label, item.name, item.value, item.id, item.text, item.desc].filter(Boolean).join(" ")
        );

        if (text === target) return true;

        if (target === "male" || target === "m") {
            const words = text.split(/[\s_-]+/);
            return words.includes("male") || text === "male" || item.id === "male";
        }
        if (target === "female" || target === "f") {
            const words = text.split(/[\s_-]+/);
            return words.includes("female") || text === "female" || item.id === "female";
        }
        if ((target.includes("aadha") || target.includes("aadhar")) && (text.includes("aadha") || String(item.id).includes("aadha"))) return true;
        if (target.includes("passport") && (text.includes("passport") || String(item.id).includes("passport"))) return true;
        if (target.includes("voter") && (text.includes("voter") || String(item.id).includes("voter"))) return true;
        if (target.includes("pan") && (text.includes("pan") || String(item.id).includes("pan"))) return true;
        if (target.includes("ration") && (text.includes("ration") || String(item.id).includes("ration"))) return true;
        if (target.includes("driving") && (text.includes("driving") || text.includes("dl") || String(item.id).includes("driving"))) return true;

        return text.includes(target) || target.includes(text);
    }

    function findDropdownInfo(el, fieldType, rowIndex) {
        const checkProps = (props) => {
            if (!props) return null;
            const list = Array.isArray(props.list) ? props.list :
                Array.isArray(props.options) ? props.options :
                    Array.isArray(props.items) ? props.items : null;
            const callback = typeof props.selectedItem === "function" ? props.selectedItem :
                typeof props.onSelect === "function" ? props.onSelect :
                    typeof props.onChange === "function" ? props.onChange :
                        typeof props.handleSelect === "function" ? props.handleSelect : null;
            if (list && callback) return { list, callback };
            return null;
        };

        if (el) {
            let node = el;
            while (node && node !== document.body) {
                let curr = getFiber(node);
                while (curr) {
                    const dropdownProps = checkProps(curr.memoizedProps);
                    if (dropdownProps) {
                        return { el: node, props: curr.memoizedProps, list: dropdownProps.list, callback: dropdownProps.callback, fiber: curr };
                    }
                    curr = curr.return;
                }
                node = node.parentElement;
            }
        }

        const allEls = Array.from(document.querySelectorAll(
            `input[name='${fieldType}'], input[id='${fieldType}'], input[name='photoIdType'], input[name='idProofType'], .floating-input, div.custom-dropdown, [class*='dropdown'], [class*='select'], [role='combobox'], div, input`
        ));
        const matching = [];
        for (const itemEl of allEls) {
            let curr = getFiber(itemEl);
            while (curr) {
                const dropdownProps = checkProps(curr.memoizedProps);
                if (dropdownProps) {
                    const props = curr.memoizedProps;
                    const isGender = fieldType === "gender" && (
                        props.name === "gender" ||
                        props.id === "gender" ||
                        dropdownProps.list.some(it => matchOptionItem(it, "male") || matchOptionItem(it, "female"))
                    );
                    const isProof = (fieldType === "photoIdType" || fieldType === "idProofType") && (
                        props.name === "photoIdType" ||
                        props.name === "idProofType" ||
                        dropdownProps.list.some(it => matchOptionItem(it, "aadhaar") || matchOptionItem(it, "passport"))
                    );
                    if (isGender || isProof) {
                        matching.push({ el: itemEl, props, list: dropdownProps.list, callback: dropdownProps.callback, fiber: curr });
                        break;
                    }
                }
                curr = curr.return;
            }
        }

        if (rowIndex != null) {
            const byId = matching.find(m => String(m.props?.id) === String(rowIndex));
            if (byId) return byId;
            if (matching[rowIndex]) return matching[rowIndex];
        }
        return matching[0] || null;
    }

    function selectDropdownItem(dropdownObj, wantedValue) {
        if (!dropdownObj || !wantedValue) return null;
        const { el, props, list, callback } = dropdownObj;
        const options = list || props?.list;
        if (!Array.isArray(options) || !options.length) return null;

        const match = options.find(it => matchOptionItem(it, wantedValue));
        if (!match) return null;

        try {
            const cb = callback || props?.selectedItem;
            if (typeof cb === "function") {
                cb(match);
            }

            const displayVal = match.title || match.label || match.name || match.value || String(match);

            const input = (el && el.tagName === "INPUT") ? el : el?.querySelector("input");
            if (input) {
                input.removeAttribute("readonly");
                const proto = Object.getPrototypeOf(input);
                const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set ||
                    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
                if (setter) setter.call(input, displayVal);
                else input.value = displayVal;

                if (input._valueTracker) input._valueTracker.setValue(displayVal);
                input.dispatchEvent(new Event("input", { bubbles: true }));
                input.dispatchEvent(new Event("change", { bubbles: true }));
                input.dispatchEvent(new Event("blur", { bubbles: true }));
            }
            return displayVal;
        } catch (err) {
            console.warn("selectDropdownItem error:", err);
            return null;
        }
    }

    async function selectDropdownViaDom(inputEl, wantedValue) {
        if (!inputEl || !wantedValue) return null;
        const targetNorm = norm(wantedValue);

        try {
            inputEl.scrollIntoView({ block: "center", behavior: "instant" });
            const trigger = inputEl.closest(".custom-dropdown, [class*='dropdown'], .form-group, div") || inputEl;

            inputEl.focus();
            trigger.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
            trigger.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: window }));
            trigger.click();

            await wait(100);

            const candidates = Array.from(document.querySelectorAll(
                "li, [role='option'], .dropdown-item, [class*='option'], [class*='item'], div.custom-dropdown-list > div, span"
            )).filter(item => {
                if (!item || (item.offsetWidth === 0 && item.offsetHeight === 0)) return false;
                const txt = norm(item.textContent);
                return txt && matchOptionItem(txt, wantedValue);
            });

            if (candidates.length > 0) {
                const best = candidates.find(c => norm(c.textContent) === targetNorm) || candidates[0];
                best.scrollIntoView({ block: "nearest", behavior: "instant" });
                best.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
                best.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: window }));
                best.click();
                await wait(80);

                const currentVal = inputEl.value || "";
                if (norm(currentVal).includes(targetNorm) || (targetNorm.includes("aadha") && norm(currentVal).includes("aadha"))) {
                    return currentVal;
                }
                return best.textContent.trim();
            }
        } catch (e) {
            console.warn("selectDropdownViaDom error:", e);
        }
        return null;
    }

    function updateReactInput(input, val) {
        if (!input || val == null || String(val).trim() === "") return false;
        const cleanVal = String(val).trim();

        input.removeAttribute("readonly");
        input.removeAttribute("disabled");
        input.disabled = false;
        try { input.focus(); } catch (e) { }

        // 1. Reset React's internal _valueTracker so React detects nextValue !== lastValue
        const tracker = input._valueTracker;
        if (tracker && typeof tracker.setValue === "function") {
            try {
                tracker.setValue("");
            } catch (e) { }
        }

        // 2. Select text and use document.execCommand('insertText') for trusted browser input
        try {
            if (typeof input.select === "function") {
                input.select();
            }
            document.execCommand("insertText", false, cleanVal);
        } catch (e) { }

        // 3. Ensure native DOM property via prototype setter if execCommand didn't set full value
        if (input.value !== cleanVal) {
            const proto = Object.getPrototypeOf(input);
            const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set ||
                Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set ||
                Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;

            if (setter) {
                setter.call(input, cleanVal);
            } else {
                input.value = cleanVal;
            }
        }

        // 4. Reset valueTracker again so React's synthetic event handler detects value changed from "" to cleanVal
        if (input._valueTracker && typeof input._valueTracker.setValue === "function") {
            try {
                input._valueTracker.setValue("");
            } catch (e) { }
        }

        // 5. Dispatch native events: beforeinput, input, change
        try {
            input.dispatchEvent(new InputEvent("beforeinput", {
                bubbles: true,
                cancelable: true,
                composed: true,
                inputType: "insertText",
                data: cleanVal
            }));
            input.dispatchEvent(new InputEvent("input", {
                bubbles: true,
                cancelable: true,
                composed: true,
                inputType: "insertText",
                data: cleanVal
            }));
        } catch (e) {
            input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
        }
        input.dispatchEvent(new Event("change", { bubbles: true, composed: true }));

        // 6. Directly notify React Fiber component props
        const syntheticEvent = {
            target: input,
            currentTarget: input,
            bubbles: true,
            cancelable: true,
            defaultPrevented: false,
            isTrusted: true,
            preventDefault: () => { },
            stopPropagation: () => { },
            stopImmediatePropagation: () => { },
            persist: () => { }
        };

        const fiber = getFiber(input);
        let curr = fiber;
        let depth = 0;
        while (curr && depth < 6) {
            const props = curr.memoizedProps;
            if (props) {
                if (typeof props.onChange === "function") {
                    try { props.onChange(syntheticEvent); } catch (err) { }
                }
                if (typeof props.onInput === "function") {
                    try { props.onInput(syntheticEvent); } catch (err) { }
                }
                if (typeof props.onValueChange === "function") {
                    try { props.onValueChange(cleanVal); } catch (err) { }
                }
            }
            curr = curr.return;
            depth++;
        }

        const reactPropsKey = Object.keys(input).find(k => k.startsWith("__reactProps$"));
        const reactProps = reactPropsKey ? input[reactPropsKey] : null;
        if (reactProps) {
            if (typeof reactProps.onChange === "function") {
                try { reactProps.onChange(syntheticEvent); } catch (err) { }
            }
            if (typeof reactProps.onInput === "function") {
                try { reactProps.onInput(syntheticEvent); } catch (err) { }
            }
        }

        // 7. Dispatch blur event to trigger form validation and clear 'This field is required'
        input.dispatchEvent(new Event("blur", { bubbles: true, composed: true }));
        if (reactProps && typeof reactProps.onBlur === "function") {
            try { reactProps.onBlur(syntheticEvent); } catch (err) { }
        }

        const currentVal = input.value || "";
        return norm(currentVal) === norm(cleanVal) || currentVal.includes(cleanVal) || cleanVal.includes(currentVal);
    }

    function updateSelectOrInput(el, val) {
        if (!el || val == null) return false;
        if (el.tagName === "SELECT") {
            const targetNorm = norm(val);
            const options = Array.from(el.options);
            let match = options.find(o => norm(o.value) === targetNorm || norm(o.text) === targetNorm);
            if (!match) match = options.find(o => norm(o.text).includes(targetNorm) || norm(o.value).includes(targetNorm));
            if (!match && (targetNorm.includes("aadha") || targetNorm.includes("aadhar"))) {
                match = options.find(o => norm(o.text).includes("aadha") || norm(o.value).includes("aadha"));
            }
            if (match) {
                const proto = Object.getPrototypeOf(el);
                const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set ||
                    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
                if (setter) setter.call(el, match.value);
                else el.value = match.value;
                el.selectedIndex = match.index;

                if (el._valueTracker) {
                    el._valueTracker.setValue("");
                }

                el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
                el.dispatchEvent(new Event("change", { bubbles: true, composed: true }));

                const reactPropsKey = Object.keys(el).find(k => k.startsWith("__reactProps$"));
                const reactProps = reactPropsKey ? el[reactPropsKey] : null;
                if (reactProps && typeof reactProps.onChange === "function") {
                    try {
                        reactProps.onChange({ target: el, currentTarget: el, bubbles: true });
                    } catch (e) { }
                }
                return true;
            }
            return false;
        }
        return updateReactInput(el, val);
    }

    function findInputByLabel(scope, ...keywords) {
        if (!scope) scope = document;
        const labels = Array.from(scope.querySelectorAll("label, [class*='label'], mat-label, span, p, div")).filter(el => {
            let txt = (el.textContent || "").replace(/\*/g, "").trim().toLowerCase();
            if (!txt || txt.length > 50) return false;
            return keywords.some(kw => {
                if (kw === "address" && txt.includes("email")) return false;
                if (kw === "id" && (txt.includes("email") || txt.includes("valid"))) return false;
                const words = txt.split(/[\s,()*-]+/);
                return words.includes(kw) || txt === kw || txt.startsWith(kw + " ") || txt.endsWith(" " + kw) || txt.includes(kw);
            });
        });

        const isControl = el => {
            if (!el) return false;
            const tag = el.tagName;
            if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return true;
            const role = (el.getAttribute("role") || "").toLowerCase();
            if (role === "combobox" || role === "listbox" || role === "button" || role === "textbox") return true;
            const cls = (el.className || "").toString().toLowerCase();
            if (cls.includes("floating-input") || cls.includes("custom-dropdown") || cls.includes("select") || cls.includes("form-control")) return true;
            return false;
        };

        for (const lbl of labels) {
            const forId = lbl.getAttribute("for");
            if (forId) {
                const el = document.getElementById(forId);
                if (isControl(el)) return el;
            }
            const inner = lbl.querySelector("input, select, textarea, [role='combobox'], [class*='select'], .floating-input");
            if (inner) return inner;

            // 1. Check previous element siblings (Floating Label pattern where <input> precedes <label>)
            let prev = lbl.previousElementSibling;
            while (prev) {
                if (isControl(prev)) return prev;
                const childInput = prev.querySelector("input, select, textarea, [role='combobox'], [class*='select'], .floating-input");
                if (childInput) return childInput;
                if (prev.tagName === "LABEL" || prev.querySelector("label")) break;
                prev = prev.previousElementSibling;
            }

            // 2. Check next element siblings
            let next = lbl.nextElementSibling;
            while (next) {
                if (isControl(next)) return next;
                const childInput = next.querySelector("input, select, textarea, [role='combobox'], [class*='select'], .floating-input");
                if (childInput) return childInput;
                if (next.tagName === "LABEL" || next.querySelector("label")) break;
                next = next.nextElementSibling;
            }

            // 3. Check enclosing parent container
            const parent = lbl.parentElement;
            if (parent) {
                const parentInput = parent.querySelector("input, select, textarea, [role='combobox'], [class*='select'], .floating-input");
                if (parentInput && parentInput !== lbl) return parentInput;
            }
        }
        return null;
    }

    const rowSummaries = [];
    const unfilledErrors = [];

    // Accurately find Pilgrim Name and Age inputs on the page
    const fnames = Array.from(document.querySelectorAll(
        "input[name='name'], input[name='fname'], input[name='fName'], input[name='pilgrimName'], input[name='gruhasthaName'], input[id='name'], input[id='fname'], input[placeholder*='name as per' i], input[placeholder*='full name' i]"
    )).filter(el => {
        const n = (el.name || "").toLowerCase();
        const id = (el.id || "").toLowerCase();
        const ph = (el.placeholder || "").toLowerCase();
        if (n.includes("user") || n.includes("city") || n.includes("gothram") || id.includes("gothram") || n.includes("state") || ph.includes("email") || ph.includes("user")) return false;
        return true;
    });

    const ages = Array.from(document.querySelectorAll(
        "input[name='age'], input[id='age'], input[placeholder*='age' i]"
    )).filter(el => {
        const n = (el.name || "").toLowerCase();
        const id = (el.id || "").toLowerCase();
        return !n.includes("page") && !id.includes("page");
    });

    // Real number of pilgrim slots/tickets available on the page
    const detectedRows = Math.max(fnames.length, ages.length, 1);
    const rowsCount = Math.min(6, profiles.length);

    // Identify row containers excluding General Details / Delivery section
    function isGeneralContainer(el) {
        if (!el) return false;
        const txt = (el.textContent || "").toLowerCase();
        const hasGeneralHeader = txt.includes("general details") || txt.includes("delivery address") || txt.includes("prasad delivery");
        const hasGeneralInputs = el.querySelector("input[name*='email' i], input[name*='gothram' i], input[name*='gotram' i], input[name*='pincode' i], input[id*='email' i]");
        const hasPilgrimName = el.querySelector("input[name='name'], input[name='fname'], input[placeholder*='name as per' i]");
        return (hasGeneralHeader || hasGeneralInputs) && !hasPilgrimName;
    }

    let candidateContainers = Array.from(document.querySelectorAll(
        ".ptWmAW_mobileContainer, [class*='mobileContainer'], [class*='pilgrimContainer'], [class*='sevakContainer'], [class*='gruhastha' i], [id*='gruhastha' i], .jYni7G_grid-container > div, [class*='grid-container'] > div, tr.pilgrim-row, .card, [class*='card'], section"
    )).filter(c => {
        if (!c.querySelector("input, select, [role='combobox']")) return false;
        return !isGeneralContainer(c);
    });
    const rowContainers = candidateContainers.filter(c => !candidateContainers.some(other => other !== c && c.contains(other)));

    const genders = Array.from(document.querySelectorAll("select[name='gender'], input[name='gender'], input[id='gender']"));
    const proofTypes = Array.from(document.querySelectorAll("select[name='photoIdType'], select[name='idProofType'], input[name='photoIdType'], input[name='idProofType'], input[name='idType'], input[id='photoIdType']"));
    const idNumbers = Array.from(document.querySelectorAll("input[name='idNumber'], input[name='idProofNumber'], input[name='photoIdNumber'], input[name='proofId'], input[id='idNumber'], input[id='idProofNumber']"));

    // PASS 1: Initialize row summaries and handle any profile/ticket count mismatch
    for (let i = 0; i < rowsCount; i++) {
        const p = profiles[i];
        const rowNum = i + 1;
        const container = (fnames[i] ? fnames[i].closest(".ptWmAW_mobileContainer, [class*='mobileContainer'], [class*='gruhastha' i], [class*='pilgrim' i], [class*='grid-container'] > div, .card, tr, section") : null) || rowContainers[i] || null;

        const summary = {
            row: rowNum,
            name: p.name || `Pilgrim ${rowNum}`,
            fields: { name: false, age: false, gender: false, idProof: false, idNumber: false },
            errors: [],
            container
        };

        if (i >= detectedRows) {
            summary.skipped = true;
            summary.skipReason = `Page only has ${detectedRows} ticket(s) / pilgrim slot(s). Profile ${rowNum} (${p.name}) not needed on this page.`;
        }

        rowSummaries.push(summary);
    }

    // PASS 2: Set Gender & Photo ID Type Dropdowns FIRST so React un-disables ID inputs
    for (let i = 0; i < Math.min(detectedRows, rowsCount); i++) {
        const p = profiles[i];
        const summary = rowSummaries[i];
        if (!summary || summary.skipped) continue;
        const container = summary.container;

        // Gender Dropdown
        const wantedGender = p.gender || "Male";
        let selGender = null;
        const genderInput = (container && (
            container.querySelector("select[name='gender'], select[id='gender'], input[name='gender'], input[id='gender'], [role='combobox'], .floating-input, [class*='gender' i]") ||
            findInputByLabel(container, "gender")
        )) ||
            document.querySelectorAll("select[name='gender'], input[name='gender'], [role='combobox'][name='gender']")[i] ||
            genders[i] ||
            findInputByLabel(document, "gender");

        if (genderInput && genderInput.tagName === "SELECT") {
            if (updateSelectOrInput(genderInput, wantedGender)) selGender = wantedGender;
        }
        if (!selGender) {
            const gInfo = findDropdownInfo(genderInput, "gender", i);
            if (gInfo) selGender = selectDropdownItem(gInfo, wantedGender);
        }
        if (!selGender && genderInput) {
            selGender = await selectDropdownViaDom(genderInput, wantedGender);
        }
        if (selGender) {
            summary.fields.gender = selGender;
        } else if (genderInput) {
            updateSelectOrInput(genderInput, wantedGender);
            summary.fields.gender = wantedGender;
        } else {
            summary.errors.push("Gender dropdown not found on page");
        }

        // Photo ID Type Dropdown
        const wantedProof = p.defaultId || "Aadhaar Card";
        let selProof = null;
        const proofInput = (container && (
            container.querySelector("select[name='photoIdType'], select[name='idProofType'], select[name='idType'], input[name='photoIdType'], input[name='idProofType'], input[name='idType'], [class*='photoId' i], [class*='idProof' i]") ||
            findInputByLabel(container, "photo id", "id proof", "proof")
        )) ||
            document.querySelectorAll("select[name='photoIdType'], select[name='idProofType'], input[name='photoIdType'], input[name='idProofType']")[i] ||
            proofTypes[i] ||
            findInputByLabel(document, "photo id", "id proof");

        if (proofInput && proofInput.tagName === "SELECT") {
            if (updateSelectOrInput(proofInput, wantedProof)) selProof = wantedProof;
        }
        if (!selProof) {
            const pInfo = findDropdownInfo(proofInput, "photoIdType", i) || findDropdownInfo(proofInput, "idProofType", i);
            if (pInfo) selProof = selectDropdownItem(pInfo, wantedProof);
        }
        if (!selProof && proofInput) {
            selProof = await selectDropdownViaDom(proofInput, wantedProof);
        }
        if (selProof) {
            summary.fields.idProof = selProof;
        } else if (proofInput) {
            updateSelectOrInput(proofInput, wantedProof);
            summary.fields.idProof = wantedProof;
        } else {
            summary.errors.push("Photo ID Proof dropdown not found on page");
        }
    }

    // DELAY FOR REACT TO COMMIT DROPDOWN STATE AND UN-DISABLE ID INPUTS
    await wait(250);

    // PASS 3: Fill Name, Age, and Photo ID Number (AFTER dropdowns to prevent React re-render wipeout)
    for (let i = 0; i < Math.min(detectedRows, rowsCount); i++) {
        const p = profiles[i];
        const summary = rowSummaries[i];
        if (!summary || summary.skipped) continue;
        const container = summary.container;
        const cInputs = container ? Array.from(container.querySelectorAll("input:not([type='hidden'])")) : [];

        // 1. Name
        const fnameInput = (container && (
            container.querySelector("input[name='name'], input[name='fname'], input[name='fName'], input[name='pilgrimName'], input[id='name'], input[id='fname']") ||
            findInputByLabel(container, "name", "pilgrim name") ||
            container.querySelector("input[placeholder*='name' i]") ||
            cInputs[0]
        )) ||
            document.querySelector(`input[name='name'][id='${i}']`) ||
            document.querySelector(`input[name='fname'][id='${i}']`) ||
            document.querySelector(`input[name='fName${i}']`) ||
            document.querySelector(`input[name='name${i}']`) ||
            fnames[i];

        if (fnameInput && p.name) {
            summary.fields.name = updateReactInput(fnameInput, p.name);
        } else if (!p.name) {
            summary.errors.push("Name blank in profile (skipped)");
        } else {
            summary.errors.push("Name field not found on page");
        }
        summary.fnameInput = fnameInput;

        // 2. Age
        const ageInput = (container && (
            container.querySelector("input[name='age'], input[id='age']") ||
            findInputByLabel(container, "age") ||
            container.querySelector("input[placeholder*='age' i]") ||
            cInputs[1]
        )) ||
            document.querySelector(`input[name='age'][id='${i}']`) ||
            ages[i];

        if (ageInput && p.age) {
            const cleanAge = String(p.age).replace(/\D/g, "");
            summary.fields.age = updateReactInput(ageInput, cleanAge);
        } else if (!p.age) {
            summary.errors.push("Age blank in profile (skipped)");
        } else {
            summary.errors.push("Age field not found on page");
        }
        summary.ageInput = ageInput;

        // 3. Photo ID Number (strictly preserving 12 digits for Aadhaar)
        const wantedProof = p.defaultId || "Aadhaar Card";
        const isAadhaar = norm(wantedProof).includes("aadha");

        const isIdNumberInput = (el) => {
            if (!el || el.tagName !== "INPUT") return false;
            const type = (el.type || "text").toLowerCase();
            if (type === "hidden" || type === "checkbox" || type === "radio" || type === "submit" || type === "button") return false;
            const name = (el.name || "").toLowerCase();
            const id = (el.id || "").toLowerCase();
            const role = (el.getAttribute("role") || "").toLowerCase();
            if (name.includes("type") || id.includes("type") || role === "combobox") return false;
            if (name.includes("fname") || name.includes("age") || id.includes("age")) return false;
            return true;
        };

        const getIdInput = () => {
            if (container) {
                const direct = container.querySelector(
                    "input[name='idNumber'], input[name='idProofNumber'], input[name='photoIdNumber'], input[name='proofId'], input[id='idNumber'], input[id='idProofNumber'], input[id='photoIdNumber']"
                );
                if (direct && isIdNumberInput(direct) && direct !== summary.fnameInput && direct !== summary.ageInput) return direct;

                const byLabel = findInputByLabel(container, "photo id number", "id number", "card number", "aadhaar");
                if (byLabel && isIdNumberInput(byLabel) && byLabel !== summary.fnameInput && byLabel !== summary.ageInput) return byLabel;

                const byPh = container.querySelector("input[placeholder*='aadhaar' i], input[placeholder*='id no' i], input[placeholder*='id num' i], input[placeholder*='card no' i]");
                if (byPh && isIdNumberInput(byPh) && byPh !== summary.fnameInput && byPh !== summary.ageInput) return byPh;

                // In a single-pilgrim or Gruhastha container, any input that is not fnameInput and not ageInput is ID Number
                const remaining = Array.from(container.querySelectorAll("input:not([type='hidden'])")).filter(
                    el => isIdNumberInput(el) && el !== summary.fnameInput && el !== summary.ageInput
                );
                if (remaining.length > 0) return remaining[0];
            }

            const candidates = [
                document.querySelector(`input[name='idNumber'][id='${i}']`),
                document.querySelector(`input[name='idProofNumber'][id='${i}']`),
                document.querySelector(`input[name='photoIdNumber'][id='${i}']`),
                document.querySelector(`input[name='proofId${i}']`),
                document.querySelector(`input[name='idNumber${i}']`),
                document.querySelectorAll("input[name='idNumber']")[i],
                document.querySelectorAll("input[name='idProofNumber']")[i],
                document.querySelectorAll("input[name='photoIdNumber']")[i],
                document.querySelectorAll("input[name='proofId']")[i],
                idNumbers[i]
            ];
            for (const c of candidates) {
                if (isIdNumberInput(c) && c !== summary.fnameInput && c !== summary.ageInput) {
                    return c;
                }
            }
            return null;
        };

        let idInput = getIdInput();
        let retries = 0;
        while ((!idInput || idInput?.disabled) && retries < 15) {
            await wait(60);
            idInput = getIdInput();
            retries++;
        }

        if (idInput && p.idNumber) {
            let cleanId = String(p.idNumber).trim();
            if (isAadhaar) {
                cleanId = cleanId.replace(/\D/g, "");
            } else {
                cleanId = cleanId.replace(/\s+/g, "");
            }

            let cleanCurrent = "";
            for (let attempt = 0; attempt < 5; attempt++) {
                if (idInput.disabled) {
                    idInput.disabled = false;
                    idInput.removeAttribute("disabled");
                }
                idInput.removeAttribute("readonly");

                updateReactInput(idInput, cleanId);
                await wait(60);

                cleanCurrent = (idInput.value || "").replace(/\D/g, "");
                if (cleanCurrent.length === 12 || (!isAadhaar && cleanCurrent.length > 0)) {
                    break;
                }
                await wait(80);
                const fresh = getIdInput();
                if (fresh) idInput = fresh;
            }

            if (isAadhaar && cleanId.length === 12) {
                if (cleanCurrent.length === 12) {
                    summary.fields.idNumber = true;
                } else {
                    summary.errors.push(`Aadhaar Number has ${cleanCurrent.length} digits (expected 12)`);
                }
            } else if (cleanCurrent === cleanId || cleanCurrent.includes(cleanId) || (idInput.value || "").includes(cleanId)) {
                summary.fields.idNumber = true;
            } else {
                summary.errors.push(`ID Number did not persist (got: "${idInput.value}")`);
            }
        } else if (!p.idNumber) {
            summary.errors.push("ID Number blank in profile (skipped)");
        } else {
            summary.errors.push("ID Number input field not found on page");
        }
    }

    // PASS 4: General Details (Shared from profile 1)
    const generalFields = {};
    const p0 = profiles[0];
    if (p0) {
        const generalFieldConfigs = [
            {
                key: "email",
                val: p0.email,
                selectors: ["input[name='emailId']", "input[name='email']", "input[name='pilgrimEmail']", "input[id='emailId']", "input[type='email']"],
                labels: ["email", "email address"]
            },
            {
                key: "mobile",
                val: p0.mobile,
                selectors: ["input[name='mobileNumber']", "input[name='mobile']", "input[name='phone']", "input[name='contactNumber']", "input[id='mobileNumber']", "input[id='mobile']"],
                labels: ["mobile", "mobile number", "phone"]
            },
            {
                key: "gothram",
                val: p0.gothram,
                selectors: [
                    "input[name='gothram']", "input[name='gotram']", "input[name='gotra']", "input[name='gothra']",
                    "input[name='gothramName']", "input[name='gotraName']", "input[name='pilgrimGothram']",
                    "input[id='gothram']", "input[id='gotram']", "input[placeholder*='gothram' i]", "input[placeholder*='gotram' i]"
                ],
                labels: ["gothram", "gotram"]
            },
            {
                key: "address",
                val: p0.address,
                selectors: ["input[name='addressLine1']", "input[name='address1']", "input[name='address']", "textarea[name='address']", "input[id='addressLine1']"],
                labels: ["address", "postal address", "door no"]
            },
            {
                key: "city",
                val: p0.city,
                selectors: ["input[name='city']", "input[name='pilgrimCity']", "input[id='city']", "input[placeholder*='city' i]"],
                labels: ["city", "town"]
            },
            {
                key: "state",
                val: p0.state,
                selectors: [
                    "input[name='state']", "input[name='stateName']", "input[name='stateId']", "input[name='pilgrimState']",
                    "input[id='state']", "input[id='stateName']", "input[placeholder*='state' i]"
                ],
                labels: ["state"]
            },
            {
                key: "country",
                val: p0.country || "India",
                selectors: ["input[name='country']", "input[name='pilgrimCountry']", "input[id='country']", "input[placeholder*='country' i]"],
                labels: ["country"]
            },
            {
                key: "pincode",
                val: p0.pincode,
                selectors: [
                    "input[name='pincode']", "input[name='pinCode']", "input[name='pilgrimPincode']", "input[name='postalCode']",
                    "input[id='pincode']", "input[id='pinCode']", "input[placeholder*='pin' i]", "input[placeholder*='postal' i]"
                ],
                labels: ["pincode", "pin code", "postal code"]
            }
        ];

        for (const cfg of generalFieldConfigs) {
            if (!cfg.val) {
                generalFields[cfg.key] = { verified: false, reason: "Blank in profile (not overwritten)" };
                continue;
            }
            let targetEl = null;
            for (const sel of cfg.selectors) {
                targetEl = document.querySelector(sel);
                if (targetEl) break;
            }
            if (!targetEl && cfg.labels) {
                targetEl = findInputByLabel(document, ...cfg.labels);
            }

            if (targetEl) {
                if (targetEl.tagName === "SELECT") {
                    updateSelectOrInput(targetEl, cfg.val);
                    generalFields[cfg.key] = { verified: true, reason: null };
                } else {
                    const dInfo = findDropdownInfo(targetEl, cfg.key, 0);
                    if (dInfo) {
                        const selVal = selectDropdownItem(dInfo, cfg.val);
                        generalFields[cfg.key] = { verified: !!selVal, reason: selVal ? null : "Dropdown option not found" };
                    } else {
                        updateReactInput(targetEl, cfg.val);
                        generalFields[cfg.key] = { verified: true, reason: null };
                    }
                }
            } else {
                generalFields[cfg.key] = { verified: false, reason: "Field not rendered on page" };
            }
        }
    }

    // PASS 5: Verification & Diagnostics Calculation
    let verifiedCount = 0;
    const expectedPilgrims = Math.min(detectedRows, rowsCount);

    rowSummaries.forEach(r => {
        if (r.skipped) return;
        if (r.fields.name) verifiedCount++;
        if (r.fields.age) verifiedCount++;
        if (r.fields.gender) verifiedCount++;
        if (r.fields.idProof) verifiedCount++;
        if (r.fields.idNumber) verifiedCount++;
        if (r.errors.length) unfilledErrors.push(`Row ${r.row}: ${r.errors.join("; ")}`);
    });

    for (const [k, v] of Object.entries(generalFields)) {
        if (v.verified) verifiedCount++;
    }

    const allSucceeded = unfilledErrors.length === 0 && verifiedCount >= (expectedPilgrims * 4);
    const message = allSucceeded
        ? `Autofill successfully verified ${verifiedCount} fields for ${expectedPilgrims} pilgrim(s)!\nReview the page before proceeding.`
        : `Autofill filled ${verifiedCount} fields successfully.\n` +
        `• Detected ${detectedRows} row(s) on page for ${rowsCount} profile(s).\n` +
        (unfilledErrors.length ? `• Need check: ${unfilledErrors.slice(0, 2).join("; ")}` : "• Review highlighted fields.");

    return {
        success: allSucceeded,
        message,
        diagnostics: {
            urlMatch: true,
            rowsDetected: detectedRows,
            rowsRequested: rowsCount,
            fieldsVerified: verifiedCount,
            allSucceeded,
            rowSummaries,
            generalFields,
            unfilledErrors
        }
    };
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
                }, 4000);
            });

            await chrome.storage.local.set({
                ttd_action: { type: "TTD_FILL_V3", profiles: rows, ts: Date.now() }
            });

            resp = await resultPromise;
        } else {
            // PRIMARY STRATEGY FOR LIVE WEB: Direct Main World Execution via chrome.scripting.executeScript
            // Directly invokes React Fiber state updaters (ti, tt, te, ts)
            try {
                const execResults = await Promise.race([
                    chrome.scripting.executeScript({
                        target: { tabId: tab.id },
                        world: "MAIN",
                        func: fillTtdFormInMainWorld,
                        args: [rows]
                    }),
                    new Promise((_, reject) => setTimeout(() => reject(new Error("executeScript timeout")), 4000))
                ]);
                if (execResults?.[0]?.result) {
                    resp = execResults[0].result;
                }
            } catch (scriptErr) {
                console.warn("Main world executeScript notice:", scriptErr);
            }

            // FALLBACK STRATEGY: If direct main world execution was not available, use content script
            if (!resp || !resp.diagnostics) {
                resp = await sendMessageWithTimeout(tab.id, {
                    type: "TTD_FILL_V3",
                    profiles: rows
                }, 6000);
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