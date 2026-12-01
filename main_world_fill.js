// Shared MAIN-world React Fiber & DOM Autofill Engine for TTD Portal
// Injected via chrome.scripting.executeScript({ world: "MAIN" }) by popup.js and background.js.
// Interacts directly with TTD Next.js React Fiber state and _valueTracker.

window.__ttdFillMainWorld = async function fillTtdFormInMainWorld(profiles) {
    const norm = s => String(s || "").replace(/\*/g, "").replace(/\s+/g, " ").trim().toLowerCase();
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const isVisible = el => !!el && (el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0);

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
        if (!text) return false;
        const targetCompact = target.replace(/\s+/g, "");
        const textCompact = text.replace(/\s+/g, "");
        if (text === target || (targetCompact && textCompact === targetCompact)) return true;

        if (target === "male" || target === "m") {
            const words = text.split(/[\s_-]+/);
            return words.includes("male") || text === "m" || item.id === "male";
        }
        if (target === "female" || target === "f") {
            const words = text.split(/[\s_-]+/);
            return words.includes("female") || text === "f" || item.id === "female";
        }
        if (target === "transgender" || target.includes("other")) {
            return text.includes("transgender") || text.includes("other");
        }
        if ((target.includes("aadha") || target.includes("aadhar")) && (text.includes("aadha") || String(item.id || "").toLowerCase().includes("aadha"))) return true;
        if (target.includes("passport") && (text.includes("passport") || String(item.id || "").toLowerCase().includes("passport"))) return true;
        if (target.includes("voter") && (text.includes("voter") || String(item.id || "").toLowerCase().includes("voter"))) return true;
        if (target.includes("pan") && (text.includes("pan") || String(item.id || "").toLowerCase().includes("pan"))) return true;
        if (target.includes("ration") && (text.includes("ration") || String(item.id || "").toLowerCase().includes("ration"))) return true;
        if (target.includes("driving") && (text.includes("driving") || text.includes("dl") || String(item.id || "").toLowerCase().includes("driving"))) return true;

        return text.includes(target) || (text.length >= 3 && target.includes(text));
    }

    function checkDropdownProps(props) {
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
    }

    function findDropdownInfo(el, fieldType, rowIndex) {
        if (el) {
            let node = el;
            while (node && node !== document.body) {
                let curr = getFiber(node);
                let depth = 0;
                while (curr && depth < 15) {
                    const dropdownProps = checkDropdownProps(curr.memoizedProps);
                    if (dropdownProps) {
                        return { el: node, props: curr.memoizedProps, list: dropdownProps.list, callback: dropdownProps.callback, fiber: curr };
                    }
                    curr = curr.return;
                    depth++;
                }
                node = node.parentElement;
            }
        }

        if (fieldType !== "gender" && fieldType !== "photoIdType" && fieldType !== "idProofType") {
            return null;
        }

        const allEls = Array.from(document.querySelectorAll(
            `input[name='${fieldType}'], input[id='${fieldType}'], input[name='photoIdType'], input[name='idProofType'], .floating-input, div.custom-dropdown, [class*='dropdown'], [class*='select'], [role='combobox']`
        ));
        const matching = [];
        for (const itemEl of allEls) {
            let curr = getFiber(itemEl);
            let depth = 0;
            while (curr && depth < 15) {
                const dropdownProps = checkDropdownProps(curr.memoizedProps);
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
                depth++;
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

                if (input._valueTracker) input._valueTracker.setValue("");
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
            const trigger = inputEl.closest(".custom-dropdown, [class*='dropdown'], mat-select, .form-group") || inputEl;

            inputEl.focus();
            trigger.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
            trigger.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: window }));
            trigger.click();

            await wait(80);

            const optionSelectors = [
                "[role='listbox'] [role='option']",
                "[role='listbox'] li",
                ".cdk-overlay-container mat-option",
                ".cdk-overlay-container [role='option']",
                "[class*='dropdown-list'] > *",
                "[class*='dropdown-menu'] > *",
                "ul[class*='list'] li",
                "li[role='option']",
                ".dropdown-item",
                "[class*='option']",
                "[class*='dropdown'] li"
            ].join(", ");

            const candidates = Array.from(document.querySelectorAll(optionSelectors)).filter(item => {
                if (!item || !isVisible(item)) return false;
                if (item.closest("#ttd-floating-dock-container")) return false;
                if (item.contains(inputEl) || item.querySelector("input, select")) return false;
                const txt = norm(item.textContent);
                if (!txt || txt.length > 45) return false;
                return matchOptionItem(txt, wantedValue);
            });

            if (candidates.length > 0) {
                const best = candidates.find(c => norm(c.textContent) === targetNorm) || candidates[0];
                best.scrollIntoView({ block: "nearest", behavior: "instant" });
                best.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
                best.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: window }));
                best.click();
                await wait(60);

                const currentVal = inputEl.value || inputEl.textContent || "";
                if (matchOptionItem(currentVal, wantedValue)) {
                    return currentVal.trim() || best.textContent.trim();
                }
                return best.textContent.trim();
            } else {
                // Dismiss menu if nothing matched so it doesn't stay open blocking other clicks
                document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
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

        const tracker = input._valueTracker;
        if (tracker && typeof tracker.setValue === "function") {
            try { tracker.setValue(""); } catch (e) { }
        }

        try {
            if (typeof input.select === "function") {
                input.select();
            }
            document.execCommand("insertText", false, cleanVal);
        } catch (e) { }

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

        if (input._valueTracker && typeof input._valueTracker.setValue === "function") {
            try { input._valueTracker.setValue(""); } catch (e) { }
        }

        try {
            input.dispatchEvent(new InputEvent("beforeinput", {
                bubbles: true, cancelable: true, composed: true,
                inputType: "insertText", data: cleanVal
            }));
            input.dispatchEvent(new InputEvent("input", {
                bubbles: true, cancelable: true, composed: true,
                inputType: "insertText", data: cleanVal
            }));
        } catch (e) {
            input.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
        }
        input.dispatchEvent(new Event("change", { bubbles: true, composed: true }));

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

        input.dispatchEvent(new Event("blur", { bubbles: true, composed: true }));
        if (reactProps && typeof reactProps.onBlur === "function") {
            try { reactProps.onBlur(syntheticEvent); } catch (err) { }
        }

        const currentVal = input.value || "";
        return norm(currentVal) === norm(cleanVal) ||
            currentVal.replace(/\s+/g, "") === cleanVal.replace(/\s+/g, "") ||
            currentVal.includes(cleanVal);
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
            if (!match && (targetNorm === "transgender" || targetNorm.includes("other"))) {
                match = options.find(o => norm(o.text).includes("other") || norm(o.text).includes("transgender"));
            }
            if (match) {
                const proto = Object.getPrototypeOf(el);
                const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set ||
                    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
                if (setter) setter.call(el, match.value);
                else el.value = match.value;
                el.selectedIndex = match.index;

                if (el._valueTracker) el._valueTracker.setValue("");

                el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
                el.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
                el.dispatchEvent(new Event("blur", { bubbles: true, composed: true }));

                const reactPropsKey = Object.keys(el).find(k => k.startsWith("__reactProps$"));
                const reactProps = reactPropsKey ? el[reactPropsKey] : null;
                if (reactProps && typeof reactProps.onChange === "function") {
                    try { reactProps.onChange({ target: el, currentTarget: el, bubbles: true }); } catch (e) { }
                }
                return el.value === match.value;
            }
            return false;
        }
        return updateReactInput(el, val);
    }

    function findInputByLabel(scope, ...keywords) {
        if (!scope) scope = document;
        const allLabels = Array.from(scope.querySelectorAll("label, [class*='label'], mat-label, span, p, div")).filter(el => {
            if (el.closest("#ttd-floating-dock-container")) return false;
            const txt = (el.textContent || "").replace(/\*/g, "").trim().toLowerCase();
            if (!txt || txt.length > 50) return false;
            // Skip container elements holding multiple fields
            if (el.querySelectorAll("input, select, textarea").length > 1) return false;
            return true;
        });

        const scoreLabel = (el) => {
            const txt = (el.textContent || "").replace(/\*/g, "").trim().toLowerCase();
            const words = txt.split(/[\s,()*-]+/);
            for (const kw of keywords) {
                if (kw === "address" && txt.includes("email")) continue;
                if ((kw === "pincode" || kw === "pin code" || kw === "postal code") && txt.includes("address")) continue;
                if (kw === "state" && txt.includes("postal")) continue;
                if (kw === "id" && (txt.includes("email") || txt.includes("valid"))) continue;
                if (kw === "name" && (txt.includes("father") || txt.includes("user") || txt.includes("gothram") || txt.includes("city"))) continue;
                if (txt === kw) return 3;
                if (words.includes(kw) || txt.startsWith(kw + " ") || txt.endsWith(" " + kw)) return 2;
                if (txt.includes(kw)) return 1;
            }
            return 0;
        };

        const labels = allLabels
            .map(el => ({ el, score: scoreLabel(el) }))
            .filter(item => item.score > 0)
            .sort((a, b) => b.score - a.score)
            .map(item => item.el);

        const isControl = el => {
            if (!el) return false;
            const tag = el.tagName;
            if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return true;
            const role = (el.getAttribute("role") || "").toLowerCase();
            if (role === "combobox" || role === "listbox" || role === "textbox") return true;
            const cls = (el.className || "").toString().toLowerCase();
            return cls.includes("floating-input") || cls.includes("custom-dropdown") || cls.includes("form-control");
        };

        for (const lbl of labels) {
            const forId = lbl.getAttribute("for");
            if (forId) {
                const el = document.getElementById(forId);
                if (isControl(el)) return el;
            }
            const inner = lbl.querySelector("input, select, textarea, [role='combobox'], [class*='select'], .floating-input");
            if (inner) return inner;

            let prev = lbl.previousElementSibling;
            while (prev) {
                if (isControl(prev)) return prev;
                const childInput = prev.querySelector("input, select, textarea, [role='combobox'], [class*='select'], .floating-input");
                if (childInput) return childInput;
                if (prev.tagName === "LABEL" || prev.querySelector("label")) break;
                prev = prev.previousElementSibling;
            }

            let next = lbl.nextElementSibling;
            while (next) {
                if (isControl(next)) return next;
                const childInput = next.querySelector("input, select, textarea, [role='combobox'], [class*='select'], .floating-input");
                if (childInput) return childInput;
                if (next.tagName === "LABEL" || next.querySelector("label")) break;
                next = next.nextElementSibling;
            }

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

    const preferVisible = list => {
        const vis = list.filter(isVisible);
        return vis.length ? vis : list;
    };

    const isSingleRowContainer = c => {
        if (!c || c.closest("#ttd-floating-dock-container")) return false;
        const nameCount = Array.from(c.querySelectorAll("input[name='name'], input[name='fname'], input[name='fName'], input[name='pilgrimName'], input[id='name'], input[id='fname']")).filter(isVisible).length;
        const ageCount = Array.from(c.querySelectorAll("input[name='age'], input[id='age']")).filter(isVisible).length;
        return nameCount <= 1 && ageCount <= 1;
    };

    const fnames = preferVisible(Array.from(document.querySelectorAll(
        "input[name='name'], input[name='fname'], input[name='fName'], input[name='pilgrimName'], input[name='gruhasthaName'], input[id='name'], input[id='fname'], input[placeholder*='name as per' i], input[placeholder*='full name' i]"
    )).filter(el => {
        if (el.closest("#ttd-floating-dock-container") || el.readOnly) return false;
        const n = (el.name || "").toLowerCase();
        const id = (el.id || "").toLowerCase();
        const ph = (el.placeholder || "").toLowerCase();
        if (["user", "city", "gothram", "gotram", "state", "country", "pincode", "address", "email", "mobile", "phone"].some(k => n.includes(k) || id.includes(k) || ph.includes(k))) return false;
        return true;
    }));

    const ages = preferVisible(Array.from(document.querySelectorAll(
        "input[name='age'], input[id='age'], input[placeholder*='age' i]"
    )).filter(el => {
        if (el.closest("#ttd-floating-dock-container")) return false;
        const n = (el.name || "").toLowerCase();
        const id = (el.id || "").toLowerCase();
        return !n.includes("page") && !id.includes("page");
    }));

    const detectedRows = Math.max(fnames.length, ages.length, 1);
    const rowsCount = Math.min(6, profiles.length);

    function isGeneralContainer(el) {
        if (!el) return false;
        const txt = (el.textContent || "").toLowerCase();
        const hasGeneralHeader = txt.includes("general details") || txt.includes("delivery address") || txt.includes("prasad delivery");
        const hasGeneralInputs = el.querySelector("input[name*='email' i], input[name*='gothram' i], input[name*='gotram' i], input[name*='pincode' i], input[id*='email' i]");
        const hasPilgrimName = el.querySelector("input[name='name'], input[name='fname'], input[placeholder*='name as per' i]");
        return (hasGeneralHeader || hasGeneralInputs) && !hasPilgrimName;
    }

    const candidateContainers = Array.from(document.querySelectorAll(
        ".ptWmAW_mobileContainer, [class*='mobileContainer'], [class*='pilgrimContainer'], [class*='sevakContainer'], [class*='gruhastha' i], [id*='gruhastha' i], .jYni7G_grid-container > div, [class*='grid-container'] > div, tr.pilgrim-row, .card, [class*='card'], section"
    )).filter(c => {
        if (!isSingleRowContainer(c)) return false;
        if (!c.querySelector("input, select, [role='combobox']")) return false;
        return !isGeneralContainer(c);
    });
    const rowContainers = candidateContainers.filter(c => !candidateContainers.some(other => other !== c && c.contains(other)));

    const genders = preferVisible(Array.from(document.querySelectorAll("select[name='gender'], input[name='gender'], input[id='gender']")).filter(el => !el.closest("#ttd-floating-dock-container")));
    const proofTypes = preferVisible(Array.from(document.querySelectorAll("select[name='photoIdType'], select[name='idProofType'], input[name='photoIdType'], input[name='idProofType'], input[name='idType'], input[id='photoIdType']")).filter(el => !el.closest("#ttd-floating-dock-container")));
    const idNumbers = preferVisible(Array.from(document.querySelectorAll("input[name='idNumber'], input[name='idProofNumber'], input[name='photoIdNumber'], input[name='proofId'], input[id='idNumber'], input[id='idProofNumber']")).filter(el => !el.closest("#ttd-floating-dock-container")));

    // PASS 1: Initialize row summaries
    for (let i = 0; i < rowsCount; i++) {
        const p = profiles[i];
        const rowNum = i + 1;
        const candidateClosest = fnames[i] ? fnames[i].closest(".ptWmAW_mobileContainer, [class*='mobileContainer'], [class*='gruhastha' i], [class*='pilgrim' i], [class*='grid-container'] > div, .card, tr, section") : null;
        const container = (isSingleRowContainer(candidateClosest) ? candidateClosest : null) || rowContainers[i] || null;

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

        const wantedGender = p.gender || "Male";
        let selGender = null;
        const genderInput = (container && (
            container.querySelector("select[name='gender'], select[id='gender'], input[name='gender'], input[id='gender'], [role='combobox'][aria-label*='gender' i]") ||
            findInputByLabel(container, "gender")
        )) ||
            document.querySelectorAll("select[name='gender'], input[name='gender'], [role='combobox'][name='gender']")[i] ||
            genders[i] ||
            findInputByLabel(document, "gender");

        summary.genderInput = genderInput;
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
        if (!selGender && genderInput) {
            const ok = updateSelectOrInput(genderInput, wantedGender);
            if (ok) selGender = wantedGender;
        }
        if (selGender) {
            summary.fields.gender = selGender;
        } else if (!genderInput) {
            summary.errors.push("Gender dropdown not found on page");
        } else {
            summary.errors.push(`Gender "${wantedGender}" was not retained`);
        }

        const wantedProof = p.defaultId || "Aadhaar Card";
        let selProof = null;
        const proofInput = (container && (
            container.querySelector("select[name='photoIdType'], select[name='idProofType'], select[name='idType'], input[name='photoIdType'], input[name='idProofType'], input[name='idType'], [class*='photoId' i], [class*='idProof' i]") ||
            findInputByLabel(container, "photo id proof", "id proof", "photo id", "proof")
        )) ||
            document.querySelectorAll("select[name='photoIdType'], select[name='idProofType'], input[name='photoIdType'], input[name='idProofType']")[i] ||
            proofTypes[i] ||
            findInputByLabel(document, "photo id proof", "id proof");

        summary.proofInput = proofInput;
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
        if (!selProof && proofInput) {
            const ok = updateSelectOrInput(proofInput, wantedProof);
            if (ok) selProof = wantedProof;
        }
        if (selProof) {
            summary.fields.idProof = selProof;
        } else if (!proofInput) {
            summary.errors.push("Photo ID Proof dropdown not found on page");
        } else {
            summary.errors.push(`ID Proof "${wantedProof}" was not retained`);
        }
    }

    // Brief settle for React to commit dropdown state and un-disable ID inputs
    await wait(140);

    // PASS 3: Fill Name, Age, and Photo ID Number
    for (let i = 0; i < Math.min(detectedRows, rowsCount); i++) {
        const p = profiles[i];
        const summary = rowSummaries[i];
        if (!summary || summary.skipped) continue;
        const container = summary.container;
        const cInputs = container
            ? Array.from(container.querySelectorAll("input:not([type='hidden'])")).filter(el => !el.readOnly && el !== summary.genderInput && el !== summary.proofInput)
            : [];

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
            if (!summary.fields.name) summary.errors.push("Name did not persist");
        } else if (!p.name) {
            summary.errors.push("Name blank in profile (skipped)");
        } else {
            summary.errors.push("Name field not found on page");
        }
        summary.fnameInput = fnameInput;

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
            if (!summary.fields.age) summary.errors.push("Age did not persist");
        } else if (!p.age) {
            summary.errors.push("Age blank in profile (skipped)");
        } else {
            summary.errors.push("Age field not found on page");
        }
        summary.ageInput = ageInput;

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
            return el !== summary.genderInput && el !== summary.proofInput;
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
                if (isIdNumberInput(c) && c !== summary.fnameInput && c !== summary.ageInput) return c;
            }
            return null;
        };

        let idInput = getIdInput();
        let retries = 0;
        while ((!idInput || idInput?.disabled) && retries < 8) {
            await wait(35);
            idInput = getIdInput();
            retries++;
        }

        if (idInput && p.idNumber) {
            let cleanId = String(p.idNumber).trim();
            cleanId = isAadhaar ? cleanId.replace(/\D/g, "") : cleanId.replace(/\s+/g, "");

            let cleanCurrent = "";
            for (let attempt = 0; attempt < 3; attempt++) {
                if (idInput.disabled) {
                    idInput.disabled = false;
                    idInput.removeAttribute("disabled");
                }
                idInput.removeAttribute("readonly");

                updateReactInput(idInput, cleanId);
                await wait(30);

                cleanCurrent = (idInput.value || "").replace(/\D/g, "");
                if ((isAadhaar && cleanCurrent.length === 12) || (!isAadhaar && (idInput.value || "").trim().length > 0)) {
                    break;
                }
                const fresh = getIdInput();
                if (fresh) idInput = fresh;
            }

            if (isAadhaar && cleanId.length === 12) {
                if (cleanCurrent.length === 12) {
                    summary.fields.idNumber = true;
                } else {
                    summary.errors.push(`Aadhaar Number has ${cleanCurrent.length} digits (expected 12)`);
                }
            } else if (cleanCurrent === cleanId || (idInput.value || "").includes(cleanId)) {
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

    // PASS 4: General Details (Shared from first profile with fallback to any selected profile)
    const generalFields = {};
    const firstWith = key => profiles.find(p => p && String(p[key] || "").trim())?.[key] || "";
    if (profiles.length > 0) {
        const generalFieldConfigs = [
            {
                key: "email",
                val: firstWith("email"),
                selectors: ["input[name='emailId']", "input[name='email']", "input[name='pilgrimEmail']", "input[id='emailId']", "input[type='email']"],
                labels: ["email", "email address"]
            },
            {
                key: "mobile",
                val: firstWith("mobile"),
                selectors: ["input[name='mobileNumber']", "input[name='mobile']", "input[name='phone']", "input[name='contactNumber']", "input[id='mobileNumber']", "input[id='mobile']"],
                labels: ["mobile", "mobile number", "phone"]
            },
            {
                key: "gothram",
                val: firstWith("gothram"),
                selectors: [
                    "input[name='gothram']", "input[name='gotram']", "input[name='gotra']", "input[name='gothra']",
                    "input[name='gothramName']", "input[name='gotraName']", "input[name='pilgrimGothram']",
                    "input[id='gothram']", "input[id='gotram']", "input[placeholder*='gothram' i]", "input[placeholder*='gotram' i]"
                ],
                labels: ["gothram", "gotram"]
            },
            {
                key: "address",
                val: firstWith("address"),
                selectors: ["input[name='addressLine1']", "input[name='address1']", "input[name='address']", "textarea[name='address']", "input[id='addressLine1']"],
                labels: ["address", "postal address", "door no"]
            },
            {
                key: "city",
                val: firstWith("city"),
                selectors: ["input[name='city']", "input[name='pilgrimCity']", "input[id='city']", "input[placeholder*='city' i]"],
                labels: ["city", "town"]
            },
            {
                key: "state",
                val: firstWith("state"),
                selectors: [
                    "select[name='state']", "select[name='stateId']",
                    "input[name='state']", "input[name='stateName']", "input[name='stateId']", "input[name='pilgrimState']",
                    "input[id='state']", "input[id='stateName']", "input[placeholder*='state' i]"
                ],
                labels: ["state"]
            },
            {
                key: "country",
                val: firstWith("country") || "India",
                selectors: ["select[name='country']", "input[name='country']", "input[name='pilgrimCountry']", "input[id='country']", "input[placeholder*='country' i]"],
                labels: ["country"]
            },
            {
                key: "pincode",
                val: firstWith("pincode"),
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
                const candidates = Array.from(document.querySelectorAll(sel)).filter(e => !e.closest("#ttd-floating-dock-container"));
                targetEl = candidates.find(isVisible) || candidates[0] || null;
                if (targetEl) break;
            }
            if (!targetEl && cfg.labels) {
                targetEl = findInputByLabel(document, ...cfg.labels);
            }

            if (targetEl) {
                if (targetEl.tagName === "SELECT") {
                    const ok = updateSelectOrInput(targetEl, cfg.val);
                    generalFields[cfg.key] = { verified: ok, reason: ok ? null : `Option "${cfg.val}" not matched` };
                } else {
                    const dInfo = findDropdownInfo(targetEl, cfg.key, 0);
                    let filled = false;
                    if (dInfo) {
                        const selVal = selectDropdownItem(dInfo, cfg.val);
                        filled = !!selVal;
                    }
                    if (!filled && (targetEl.readOnly || targetEl.getAttribute("role") === "combobox" || targetEl.classList.contains("floating-input"))) {
                        const domVal = await selectDropdownViaDom(targetEl, cfg.val);
                        filled = !!domVal;
                    }
                    if (!filled) {
                        filled = updateReactInput(targetEl, cfg.val);
                    }
                    generalFields[cfg.key] = { verified: filled, reason: filled ? null : "Value not retained on page" };
                }
            } else {
                generalFields[cfg.key] = { verified: false, reason: "Field not rendered on page" };
            }
        }
    }

    // PASS 4.5: Post-fill settle & self-heal retry for React re-renders (e.g. Row 1 Name)
    await wait(80);
    const getVisibleFnames = () => preferVisible(Array.from(document.querySelectorAll(
        "input[name='name'], input[name='fname'], input[name='fName'], input[name='pilgrimName'], input[name='gruhasthaName'], input[id='name'], input[id='fname'], input[placeholder*='name as per' i], input[placeholder*='full name' i]"
    )).filter(el => !el.closest("#ttd-floating-dock-container") && !el.readOnly && !["user", "city", "gothram", "gotram", "state", "country", "pincode", "address", "email", "mobile", "phone"].some(k => (el.name || "").toLowerCase().includes(k) || (el.id || "").toLowerCase().includes(k))));

    for (let i = 0; i < Math.min(detectedRows, rowsCount); i++) {
        const p = profiles[i];
        const summary = rowSummaries[i];
        if (!summary || summary.skipped) continue;

        if (p.name) {
            let fnEl = (summary.fnameInput && summary.fnameInput.isConnected) ? summary.fnameInput : getVisibleFnames()[i];
            const currentName = (fnEl?.value || "").trim();
            if (fnEl && norm(currentName) !== norm(p.name)) {
                for (let retry = 0; retry < 2; retry++) {
                    updateReactInput(fnEl, p.name);
                    await wait(35);
                    if (norm(fnEl.value || "") === norm(p.name)) break;
                    fnEl = getVisibleFnames()[i] || fnEl;
                }
                summary.fields.name = norm(fnEl.value || "") === norm(p.name);
                if (summary.fields.name) {
                    summary.errors = summary.errors.filter(e => !e.startsWith("Name"));
                } else if (!summary.errors.some(e => e.startsWith("Name"))) {
                    summary.errors.push("Name did not persist");
                }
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
        if (v.verified) {
            verifiedCount++;
        } else if (v.reason && !v.reason.includes("Blank") && !v.reason.includes("not rendered")) {
            unfilledErrors.push(`General (${k}): ${v.reason}`);
        }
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
};
