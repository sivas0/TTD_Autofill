// TTD Pilgrim Autofill & Multi-Mode Assistant (v3.4.0)
// Independent 3-in-1 Engine:
//  - Module 1: 1-Click Fast Autofill & React Fiber State Sync
//  - Module 2: In-Page Floating Assistant Dock & "Rapid Paste Mode"
//  - Module 3: Type Assist & 4-Digit Aadhaar Formatter (Anti-Paste Bypass)
// 100% Local Storage - Zero external telemetry - Never auto-submits forms.

(function () {
  if (window.__TTD_MULTI_ASSISTANT_LOADED__) {
    return;
  }
  window.__TTD_MULTI_ASSISTANT_LOADED__ = true;

  const wait = ms => new Promise(r => setTimeout(r, ms));
  const norm = s => String(s || "").replace(/\*/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  const visible = e => !!e && (e.offsetWidth > 0 || e.offsetHeight > 0 || e.getClientRects().length > 0);

  // Active state for in-page assistant
  let currentProfiles = [];
  let rapidPasteActive = true;
  let rapidQueue = [];
  let rapidIndex = 0;
  let dockVisible = false;
  let lastFocusedInput = null;

  // Track last focused form control outside the floating dock so Mode 3 works seamlessly
  document.addEventListener("focusin", (e) => {
    const el = e.target;
    if (!el || el.closest("#ttd-floating-dock-container")) return;
    if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") {
      lastFocusedInput = el;
    }
  }, true);

  // =========================================================================
  // MODULE 1: 1-CLICK FAST AUTOFILL & REACT FIBER ENGINE
  // =========================================================================

  function getControlDescriptor(el) {
    if (!el) return "";
    const parts = [];

    const fcn = el.getAttribute("formcontrolname") || el.getAttribute("formControlName");
    if (fcn) parts.push(fcn);

    const name = el.getAttribute("name");
    if (name) parts.push(name);

    const ariaLabel = el.getAttribute("aria-label");
    if (ariaLabel) parts.push(ariaLabel);

    const placeholder = el.getAttribute("placeholder");
    if (placeholder) parts.push(placeholder);

    if (el.id) {
      parts.push(el.id);
      try {
        const lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (lbl) parts.push(lbl.textContent);
      } catch { }
    }

    const box = el.closest("mat-form-field, .mat-mdc-form-field, .form-group, .form-field, [class*='form-field'], [class*='form-group']") ||
      el.parentElement;

    if (box) {
      const labelEl = box.querySelector("mat-label, label, .mdc-floating-label, [class*='label']");
      if (labelEl && labelEl !== el) {
        parts.push(labelEl.textContent);
      }
    }

    return norm(parts.join(" "));
  }

  function getAllFormControls(scope = document) {
    return Array.from(
      scope.querySelectorAll(
        "input:not([type='hidden']):not([type='checkbox']):not([type='radio']), " +
        "select, mat-select, [role='combobox'], .floating-input, textarea"
      )
    ).filter(visible);
  }

  function detectPilgrimRows() {
    const isSingleRow = c => {
      if (!c || c.closest("#ttd-floating-dock-container")) return false;
      const ageCnt = Array.from(c.querySelectorAll("input[name='age'], input[id='age']")).filter(visible).length;
      const nameCnt = Array.from(c.querySelectorAll("input[name='name'], input[name='fname'], input[name='fName'], input[name='pilgrimName'], input[id='name'], input[id='fname']")).filter(visible).length;
      return ageCnt <= 1 && nameCnt <= 1;
    };

    // Priority 1: Direct TTD React inputs: name="name" or name="fname"
    const fnames = Array.from(document.querySelectorAll("input[name='name'], input[name='fname'], input[name='fName'], input[name='pilgrimName'], input[id='name'], input[id='fname']"))
      .filter(el => visible(el) && !el.closest("#ttd-floating-dock-container") && !el.readOnly);
    if (fnames.length > 0) {
      const ages = Array.from(document.querySelectorAll("input[name='age'], input[id='age']")).filter(visible);
      const genders = Array.from(document.querySelectorAll("input[name='gender'], select[name='gender'], input[id='gender'], select[id='gender'], [role='combobox'][aria-label*='gender' i]")).filter(visible);
      const proofTypes = Array.from(document.querySelectorAll("input[name='photoIdType'], select[name='photoIdType'], input[name='idProofType'], select[name='idProofType'], input[name='idType'], select[name='idType'], input[id='photoIdType'], select[id='photoIdType']")).filter(visible);
      const idNumbers = Array.from(document.querySelectorAll("input[name='idNumber'], input[name='idProofNumber'], input[name='photoIdNumber'], input[name='proofId'], input[id='idNumber'], input[id='idProofNumber']")).filter(visible);

      return fnames.map((fnameInput, index) => {
        const candidateClosest = fnameInput.closest("tr, [class*='card'], .card, [class*='row'], .row, form, section");
        const rowContainer = (isSingleRow(candidateClosest) ? candidateClosest : null) ||
          (isSingleRow(fnameInput.parentElement?.parentElement) ? fnameInput.parentElement.parentElement : null) ||
          document;
        return {
          rowNumber: index + 1,
          container: rowContainer,
          nameEl: fnameInput,
          ageEl: ages[index] || rowContainer.querySelector("input[name='age'], input[id='age']"),
          genderEl: genders[index] || rowContainer.querySelector("input[name='gender'], select[name='gender'], input[id='gender'], select[id='gender']"),
          idProofEl: proofTypes[index] || rowContainer.querySelector("input[name='photoIdType'], select[name='photoIdType'], input[name='idProofType'], select[name='idProofType'], input[name='idType'], select[name='idType']"),
          idNumberEl: idNumbers[index] || rowContainer.querySelector("input[name='idNumber'], input[name='idProofNumber'], input[name='photoIdNumber'], input[name='proofId'], input[id='idNumber'], input[id='idProofNumber']")
        };
      });
    }

    // Priority 2: Mobile containers, Angular, or generic card/row containers
    const candidateContainers = Array.from(
      document.querySelectorAll(
        ".ptWmAW_mobileContainer, [class*='mobileContainer'], [class*='gruhastha' i], [id*='gruhastha' i], .jYni7G_grid-container > div, " +
        "[formarrayname] > div, [formarrayname] > mat-card, " +
        ".pilgrim-row, .pilgrim-card, mat-card, .mat-mdc-card, .card, tr"
      )
    ).filter(visible);

    const validContainers = candidateContainers.filter(c => {
      const controls = getAllFormControls(c);
      const descs = controls.map(getControlDescriptor);
      const hasName = descs.some(d => d.includes("name") && !d.includes("photo") && !d.includes("id"));
      const hasAge = descs.some(d => d.includes("age"));
      return hasName && hasAge;
    });

    const innermost = validContainers.filter(c => !validContainers.some(other => other !== c && c.contains(other)));
    if (innermost.length > 0) {
      return innermost.map((container, index) => ({
        rowNumber: index + 1,
        container,
        nameEl: null,
        ageEl: null,
        genderEl: null,
        idProofEl: null,
        idNumberEl: null
      }));
    }

    // Priority 3: Correlated grouping across document
    const controls = getAllFormControls();
    const nameInputs = controls.filter(el => {
      const d = getControlDescriptor(el);
      return (d.includes("pilgrim name") || d.includes("name")) &&
        !d.includes("photo") && !d.includes("id") && !d.includes("city") &&
        !d.includes("state") && !d.includes("user") && !d.includes("email");
    });

    if (nameInputs.length > 0) {
      return nameInputs.map((nameInput, index) => ({
        rowNumber: index + 1,
        container: nameInput.closest("tr, mat-card, .card, div") || document,
        nameEl: nameInput,
        ageEl: null,
        genderEl: null,
        idProofEl: null,
        idNumberEl: null
      }));
    }

    return [];
  }

  // React Fiber state synchronization
  function trySyncReactFiber(element, value) {
    if (!element) return;
    try {
      const fiberKey = Object.keys(element).find(k => k.startsWith("__reactFiber$") || k.startsWith("__reactInternalInstance$"));
      if (!fiberKey) return;

      let fiber = element[fiberKey];
      let depth = 0;
      while (fiber && depth < 20) {
        const props = fiber.memoizedProps;
        if (props) {
          if (typeof props.onSelect === "function") {
            try { props.onSelect(value); } catch { }
          }
          if (typeof props.setFieldValue === "function" && element.name) {
            try { props.setFieldValue(element.name, value); } catch { }
          }
          if (typeof props.setValue === "function") {
            try { props.setValue(value); } catch { }
          }
          if (typeof props.setSelected === "function") {
            try { props.setSelected(value); } catch { }
          }
        }
        fiber = fiber.return;
        depth++;
      }
    } catch { }
  }

  async function fillTextInput(el, val) {
    if (!el || val == null || String(val).trim() === "") {
      return { success: false, reason: "Element missing or value empty" };
    }
    const cleanVal = String(val).trim();

    try {
      el.scrollIntoView({ block: "center", behavior: "instant" });
      el.removeAttribute("readonly");
      el.removeAttribute("disabled");
      el.disabled = false;
      el.focus();

      // 1. Reset React _valueTracker
      if (el._valueTracker && typeof el._valueTracker.setValue === "function") {
        try { el._valueTracker.setValue(""); } catch { }
      }

      // 2. Select text & execCommand insertText
      try {
        if (typeof el.select === "function") el.select();
        document.execCommand("insertText", false, cleanVal);
      } catch { }

      // 3. Dispatch Synthetic Clipboard Paste with DataTransfer (React 18 friendly)
      if (el.value !== cleanVal) {
        try {
          const dt = new DataTransfer();
          dt.setData("text/plain", cleanVal);
          const pasteEvt = new ClipboardEvent("paste", {
            bubbles: true,
            cancelable: true,
            composed: true,
            clipboardData: dt
          });
          el.dispatchEvent(pasteEvt);
        } catch { }
      }

      // 4. Fallback Prototype setter
      if (el.value !== cleanVal) {
        const proto = Object.getPrototypeOf(el);
        const descriptor = Object.getOwnPropertyDescriptor(proto, "value") ||
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value") ||
          Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
        if (descriptor?.set) {
          descriptor.set.call(el, cleanVal);
        } else {
          el.value = cleanVal;
        }
      }

      // 5. Reset valueTracker again
      if (el._valueTracker && typeof el._valueTracker.setValue === "function") {
        try { el._valueTracker.setValue(""); } catch { }
      }

      // 6. Dispatch InputEvents with insertFromPaste inputType
      try {
        el.dispatchEvent(new InputEvent("input", {
          bubbles: true,
          cancelable: true,
          composed: true,
          inputType: "insertFromPaste",
          data: cleanVal
        }));
      } catch {
        el.dispatchEvent(new Event("input", { bubbles: true, cancelable: true }));
      }
      el.dispatchEvent(new Event("change", { bubbles: true, cancelable: true }));

      // 7. Sync React Fiber directly
      trySyncReactFiber(el, cleanVal);

      // 8. Blur to trigger validation and clear required notices
      el.dispatchEvent(new Event("blur", { bubbles: true, cancelable: true }));

      const finalVal = el.value || "";
      const verified = norm(finalVal) === norm(cleanVal) ||
        finalVal.replace(/\s+/g, "") === cleanVal.replace(/\s+/g, "") ||
        finalVal.includes(cleanVal);

      return {
        success: verified,
        reason: verified ? null : `Value not retained (got: "${finalVal}")`
      };
    } catch (err) {
      return { success: false, reason: err.message };
    }
  }

  async function fillNativeSelect(selectEl, wanted) {
    if (!selectEl || !wanted) return { success: false, reason: "Missing select element or value" };
    const targetNorm = norm(wanted);
    const options = Array.from(selectEl.options);

    const targetCompact = targetNorm.replace(/\s+/g, "");
    let match = options.find(o => norm(o.text) === targetNorm || norm(o.value) === targetNorm ||
      norm(o.text).replace(/\s+/g, "") === targetCompact || norm(o.value).replace(/\s+/g, "") === targetCompact) ||
      options.find(o => norm(o.text).includes(targetNorm) || norm(o.value).includes(targetNorm));

    if (!match && (targetNorm.includes("aadhaar") || targetNorm.includes("aadhar"))) {
      match = options.find(o => norm(o.text).includes("aadha") || norm(o.value).includes("aadha"));
    }
    if (!match && targetNorm.includes("passport")) {
      match = options.find(o => norm(o.text).includes("passport") || norm(o.value).includes("passport"));
    }
    if (!match && (targetNorm === "transgender" || targetNorm.includes("other"))) {
      match = options.find(o => norm(o.text).includes("other") || norm(o.text).includes("transgender"));
    }

    if (!match) return { success: false, reason: `Option "${wanted}" not found` };

    selectEl.focus();
    selectEl.value = match.value;
    selectEl.selectedIndex = match.index;
    selectEl.dispatchEvent(new Event("input", { bubbles: true }));
    selectEl.dispatchEvent(new Event("change", { bubbles: true }));
    selectEl.dispatchEvent(new Event("blur", { bubbles: true }));

    const verified = selectEl.value === match.value;
    return { success: verified, reason: verified ? null : "Value did not persist in native select" };
  }

  async function fillMatSelect(matSelectEl, wanted) {
    if (!matSelectEl || !wanted) return { success: false, reason: "Missing dropdown element or value" };
    const targetNorm = norm(wanted);

    try {
      matSelectEl.scrollIntoView({ block: "center", behavior: "instant" });
      await wait(60);

      const trigger = matSelectEl.querySelector(".mat-mdc-select-trigger, .mat-select-trigger") || matSelectEl;
      trigger.focus();
      trigger.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
      trigger.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: window }));
      trigger.click();

      let matchingOption = null;
      const startTime = Date.now();

      while (Date.now() - startTime < 800) {
        await wait(60);
        const overlay = document.querySelector(".cdk-overlay-container, div[role='listbox'], .mat-select-panel, .mat-mdc-select-panel");
        const container = overlay || document;
        const options = Array.from(
          container.querySelectorAll("mat-option, .mat-mdc-option, [role='option'], .ng-option, li")
        ).filter(visible);

        if (options.length > 0) {
          matchingOption = options.find(o => norm(o.textContent) === targetNorm) ||
            options.find(o => norm(o.textContent).includes(targetNorm));

          if (!matchingOption && (targetNorm.includes("aadhaar") || targetNorm.includes("aadhar"))) {
            matchingOption = options.find(o => norm(o.textContent).includes("aadha"));
          }
          if (!matchingOption && targetNorm.includes("passport")) {
            matchingOption = options.find(o => norm(o.textContent).includes("passport"));
          }
          if (!matchingOption && (targetNorm === "male" || targetNorm === "m")) {
            matchingOption = options.find(o => norm(o.textContent) === "male" || norm(o.textContent) === "m");
          }
          if (!matchingOption && (targetNorm === "female" || targetNorm === "f")) {
            matchingOption = options.find(o => norm(o.textContent) === "female" || norm(o.textContent) === "f");
          }

          if (matchingOption) break;
        }
      }

      if (!matchingOption) {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
        const backdrop = document.querySelector(".cdk-overlay-backdrop");
        if (backdrop) backdrop.click();
        await wait(80);
        return { success: false, reason: `Option "${wanted}" not found in dropdown overlay` };
      }

      matchingOption.scrollIntoView({ block: "nearest", behavior: "instant" });
      matchingOption.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
      matchingOption.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: window }));
      matchingOption.click();

      await wait(120);

      const selectText = norm(matSelectEl.textContent);
      const isVerified = selectText.includes(targetNorm) ||
        (targetNorm.includes("aadhaar") && selectText.includes("aadha")) ||
        (targetNorm.includes("passport") && selectText.includes("passport")) ||
        (targetNorm === "male" && (selectText.includes("male") || selectText.includes("m")));

      return {
        success: isVerified,
        reason: isVerified ? null : `Dropdown selected, display text was "${selectText}"`
      };
    } catch (err) {
      return { success: false, reason: err.message };
    }
  }

  async function fillDropdown(el, wanted) {
    if (!el || !wanted) return { success: false, reason: "Missing dropdown element or value" };
    const targetNorm = norm(wanted);

    if (el.tagName === "INPUT" && (norm(el.value).includes(targetNorm) || (targetNorm.includes("aadha") && norm(el.value).includes("aadha")))) {
      return { success: true, reason: null };
    }

    if (el.tagName === "SELECT") {
      return fillNativeSelect(el, wanted);
    }

    if (el.tagName === "MAT-SELECT" || el.getAttribute("role") === "combobox" || el.classList.contains("floating-input") || el.tagName === "INPUT") {
      return fillMatSelect(el, wanted);
    }

    const innerSelect = el.querySelector("select");
    if (innerSelect) return fillNativeSelect(innerSelect, wanted);

    const innerMat = el.querySelector("mat-select, [role='combobox']");
    if (innerMat) return fillMatSelect(innerMat, wanted);

    return { success: false, reason: "Unsupported dropdown element: " + el.tagName };
  }

  // 1-Click Autofill Orchestrator
  async function run1ClickAutofill(profiles) {
    currentProfiles = profiles || [];
    initRapidQueue(currentProfiles);

    const diagnostics = {
      urlMatch: true,
      rowsDetected: 0,
      rowsRequested: profiles.length,
      fieldsVerified: 0,
      allSucceeded: false,
      rowSummaries: [],
      generalFields: {},
      unfilledErrors: []
    };

    const detectedRows = detectPilgrimRows();
    diagnostics.rowsDetected = detectedRows.length;
    const rowsCount = Math.min(6, profiles.length);

    const allInputs = getAllFormControls().filter(e => !e.closest("#ttd-floating-dock-container"));
    const nameInputs = allInputs.filter(e => {
      const d = getControlDescriptor(e);
      return (d.includes("name") || d.includes("fname")) &&
        !d.includes("photo") && !d.includes("id") && !d.includes("city") && !d.includes("user") && !d.includes("email") && !d.includes("gothram");
    });
    const ageInputs = allInputs.filter(e => getControlDescriptor(e).includes("age"));
    const idNumberInputs = allInputs.filter(e => {
      const d = getControlDescriptor(e);
      return (d.includes("id") && (d.includes("number") || d.includes("card") || d.includes("proof"))) ||
        d.includes("aadhaar") || d.includes("passport");
    });
    const dropdowns = Array.from(document.querySelectorAll("select, mat-select, [role='combobox'], .floating-input"))
      .filter(e => visible(e) && !e.closest("#ttd-floating-dock-container"));
    const genderDropdowns = dropdowns.filter(e => getControlDescriptor(e).includes("gender"));
    const proofDropdowns = dropdowns.filter(e => {
      const d = getControlDescriptor(e);
      return d.includes("photo id") || d.includes("id proof") || d.includes("id type");
    });

    const rowSummaries = [];
    let needsAsyncSettle = false;

    // PASS 1: Dropdowns first so dynamic frameworks un-disable Photo ID Number
    for (let i = 0; i < rowsCount; i++) {
      const p = profiles[i];
      const rowNum = i + 1;
      const detected = detectedRows[i];

      const rowSummary = {
        row: rowNum,
        name: p.name || `Pilgrim ${rowNum}`,
        fields: { name: false, age: false, gender: false, idProof: false, idNumber: false },
        errors: [],
        detected
      };

      const genderEl = detected?.genderEl || genderDropdowns[i];
      const wantedGender = p.gender || "Male";
      if (genderEl && p.gender) {
        if (genderEl.tagName !== "SELECT") needsAsyncSettle = true;
        const res = await fillDropdown(genderEl, p.gender);
        rowSummary.fields.gender = res.success ? p.gender : false;
        if (!res.success) rowSummary.errors.push(`Gender: ${res.reason}`);
      } else if (!genderEl) {
        rowSummary.errors.push("Gender dropdown not found on page");
      }

      const proofEl = detected?.idProofEl || proofDropdowns[i];
      const wantedProof = p.defaultId || "Aadhaar Card";
      if (proofEl) {
        if (proofEl.tagName !== "SELECT") needsAsyncSettle = true;
        const res = await fillDropdown(proofEl, wantedProof);
        rowSummary.fields.idProof = res.success ? wantedProof : false;
        if (!res.success) rowSummary.errors.push(`ID Proof: ${res.reason}`);
      } else {
        rowSummary.errors.push("ID Proof dropdown not found on page");
      }

      const idCandidate = detected?.idNumberEl || idNumberInputs[i];
      if (idCandidate?.disabled) needsAsyncSettle = true;

      rowSummaries.push(rowSummary);
    }

    if (needsAsyncSettle) {
      await wait(80);
    }

    // PASS 2: Name, Age, Photo ID Number
    for (let i = 0; i < rowsCount; i++) {
      const p = profiles[i];
      const rowSummary = rowSummaries[i];
      const detected = rowSummary.detected;
      delete rowSummary.detected;

      const nameEl = detected?.nameEl || nameInputs[i];
      if (nameEl && p.name) {
        const res = await fillTextInput(nameEl, p.name);
        rowSummary.fields.name = res.success;
        if (!res.success) rowSummary.errors.push(`Name: ${res.reason}`);
      } else if (!p.name) {
        rowSummary.errors.push("Name blank in profile");
      } else {
        rowSummary.errors.push("Name input field not found on page");
      }

      const ageEl = detected?.ageEl || ageInputs[i];
      if (ageEl && p.age) {
        const res = await fillTextInput(ageEl, p.age);
        rowSummary.fields.age = res.success;
        if (!res.success) rowSummary.errors.push(`Age: ${res.reason}`);
      } else if (!p.age) {
        rowSummary.errors.push("Age blank in profile");
      } else {
        rowSummary.errors.push("Age input field not found on page");
      }

      const wantedProof = p.defaultId || "Aadhaar Card";
      const idEl = detected?.idNumberEl || idNumberInputs[i];
      const isAadhaar = norm(wantedProof).includes("aadha");
      const cleanWantedId = isAadhaar ? String(p.idNumber || "").replace(/\D/g, "") : String(p.idNumber || "").replace(/\s+/g, "");

      if (idEl && p.idNumber) {
        idEl.disabled = false;
        idEl.removeAttribute("disabled");
        const res = await fillTextInput(idEl, cleanWantedId);
        rowSummary.fields.idNumber = res.success;
        if (!res.success) rowSummary.errors.push(`ID Number: ${res.reason}`);
      } else if (!p.idNumber) {
        rowSummary.errors.push("ID Number blank in profile");
      } else {
        rowSummary.errors.push("ID Number field not found on page");
      }

      if (isAadhaar && cleanWantedId) {
        const liveVal = idEl?.value ? idEl.value.replace(/\D/g, "") : "";
        if (liveVal.length === 0) {
          rowSummary.fields.idNumber = false;
          rowSummary.errors.push(`Aadhaar Number has 0 digits on page (expected 12)`);
        } else if (liveVal.length !== 12) {
          rowSummary.fields.idNumber = false;
          rowSummary.errors.push(`Aadhaar Number has ${liveVal.length} digits (expected 12)`);
        }
      }

      diagnostics.rowSummaries.push(rowSummary);
    }

    // General Details (Shared from first profile with fallback across selected profiles)
    const firstWith = key => profiles.find(p => p && String(p[key] || "").trim())?.[key] || "";
    if (profiles.length > 0) {
      const generalFieldConfigs = [
        { key: "email", val: firstWith("email"), descTerms: ["email", "emailid"], excludeTerms: [] },
        { key: "mobile", val: firstWith("mobile"), descTerms: ["mobile", "phone", "contact"], excludeTerms: [] },
        { key: "gothram", val: firstWith("gothram"), descTerms: ["gothram", "gotram", "gotra", "gothra"], excludeTerms: [] },
        { key: "address", val: firstWith("address"), descTerms: ["address", "street"], excludeTerms: ["email"] },
        { key: "city", val: firstWith("city"), descTerms: ["city", "town"], excludeTerms: [] },
        { key: "state", val: firstWith("state"), descTerms: ["state", "province"], excludeTerms: ["postal"] },
        { key: "country", val: firstWith("country") || "India", descTerms: ["country"], excludeTerms: [] },
        { key: "pincode", val: firstWith("pincode"), descTerms: ["pincode", "pin code", "postal code", "pinCode"], excludeTerms: ["address"] }
      ];

      for (const cfg of generalFieldConfigs) {
        if (!cfg.val) {
          diagnostics.generalFields[cfg.key] = { verified: false, reason: "Blank in profile (not overwritten)" };
          continue;
        }

        // Priority 1: Exact name/id match; Priority 2: Partial name/id; Priority 3: Descriptor with exclusions
        const matchEl =
          allInputs.find(el => {
            const n = (el.name || "").toLowerCase();
            const id = (el.id || "").toLowerCase();
            return cfg.descTerms.some(t => n === t.toLowerCase() || id === t.toLowerCase());
          }) ||
          allInputs.find(el => {
            const n = (el.name || "").toLowerCase();
            const id = (el.id || "").toLowerCase();
            return cfg.descTerms.some(t => n.includes(t.toLowerCase()) || id.includes(t.toLowerCase()));
          }) ||
          allInputs.find(el => {
            const d = getControlDescriptor(el);
            if (cfg.excludeTerms.some(ex => d.includes(ex))) return false;
            return cfg.descTerms.some(term => d.includes(term.toLowerCase()));
          });

        if (matchEl) {
          if (matchEl.tagName === "SELECT" || matchEl.tagName === "MAT-SELECT") {
            const res = await fillDropdown(matchEl, cfg.val);
            diagnostics.generalFields[cfg.key] = { verified: res.success, reason: res.reason };
          } else {
            const res = await fillTextInput(matchEl, cfg.val);
            diagnostics.generalFields[cfg.key] = { verified: res.success, reason: res.reason };
          }
        } else {
          diagnostics.generalFields[cfg.key] = { verified: false, reason: "Field not rendered on page" };
        }
      }
    }

    // Diagnostic Assessment
    let verifiedCount = 0;
    diagnostics.rowSummaries.forEach(r => {
      if (r.fields.name) verifiedCount++;
      if (r.fields.age) verifiedCount++;
      if (r.fields.gender) verifiedCount++;
      if (r.fields.idProof) verifiedCount++;
      if (r.fields.idNumber) verifiedCount++;
      if (r.errors.length) diagnostics.unfilledErrors.push(`Row ${r.row}: ${r.errors.join("; ")}`);
    });

    for (const [k, v] of Object.entries(diagnostics.generalFields)) {
      if (v.verified) {
        verifiedCount++;
      } else if (v.reason && !v.reason.includes("Blank") && !v.reason.includes("not rendered")) {
        diagnostics.unfilledErrors.push(`General (${k}): ${v.reason}`);
      }
    }

    diagnostics.fieldsVerified = verifiedCount;
    diagnostics.allSucceeded = diagnostics.unfilledErrors.length === 0 && verifiedCount >= (rowsCount * 4);

    if (!diagnostics.allSucceeded) {
      showToast("⚠️ Some fields need attention. Open Rapid Paste dock below to fill quickly with Ctrl+V.", 4500);
      ensureDockOpen();
    } else {
      showToast(`✓ Autofill verified ${verifiedCount} fields successfully!`, 3000);
    }

    const message = diagnostics.allSucceeded
      ? `Autofill successfully verified ${verifiedCount} fields across ${rowsCount} pilgrim(s)!\nReview the page before proceeding.`
      : `Autofill completed with notices (${verifiedCount} fields verified).\n` +
      `• Detected ${diagnostics.rowsDetected} row(s) on page for ${rowsCount} profile(s).\n` +
      (diagnostics.unfilledErrors.length ? `• ${diagnostics.unfilledErrors.slice(0, 3).join("\n• ")}` : "• Review highlighted fields.");

    return {
      success: diagnostics.allSucceeded,
      message,
      diagnostics
    };
  }

  // =========================================================================
  // MODULE 2: IN-PAGE FLOATING DOCK & "RAPID PASTE MODE"
  // =========================================================================

  function copyViaExecCommand(text) {
    try {
      const active = document.activeElement;
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      if (active && typeof active.focus === "function") active.focus();
      return ok;
    } catch {
      return false;
    }
  }

  function copyToClipboardReliable(text) {
    const syncOk = copyViaExecCommand(text);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).catch(() => {
        if (!syncOk) showToast("⚠️ Click page once if clipboard copy was blocked.", 2500);
      });
    } else if (!syncOk) {
      showToast("⚠️ Could not auto-copy to clipboard; click a chip manually.", 2500);
    }
  }

  let generalCopyItems = [];

  function initRapidQueue(profiles) {
    rapidQueue = [];
    generalCopyItems = [];
    rapidIndex = 0;

    // Sequential Cmd+V / Ctrl+V queue: ONLY Name and Aadhaar (Age is displayed inline for manual typing)
    (profiles || []).forEach((p, pIdx) => {
      const pNum = pIdx + 1;
      if (p.name) rapidQueue.push({ id: `p${pNum}_name`, label: `P${pNum} Name`, value: p.name, pilgrim: pNum, field: "name" });
      if (p.idNumber) {
        const cleanId = (p.defaultId || "Aadhaar Card").includes("Aadhaar") ? p.idNumber.replace(/\D/g, "") : p.idNumber.trim();
        rapidQueue.push({ id: `p${pNum}_id`, label: `P${pNum} Aadhaar`, value: cleanId, pilgrim: pNum, field: "idNumber" });
      }
    });

    const firstWith = key => (profiles || []).find(p => p && String(p[key] || "").trim())?.[key] || "";
    const email = firstWith("email");
    const gothram = firstWith("gothram");
    const address = firstWith("address");
    const city = firstWith("city");
    const state = firstWith("state");
    const pincode = firstWith("pincode");

    if (email) generalCopyItems.push({ id: "gen_email", label: "Email", value: email });
    if (gothram) generalCopyItems.push({ id: "gen_gothram", label: "Gothram", value: gothram });
    if (address) generalCopyItems.push({ id: "gen_address", label: "Address", value: address });
    if (city) generalCopyItems.push({ id: "gen_city", label: "City", value: city });
    if (state) generalCopyItems.push({ id: "gen_state", label: "State", value: state });
    if (pincode) generalCopyItems.push({ id: "gen_pincode", label: "Pincode", value: pincode });

    if (rapidQueue.length > 0 && rapidPasteActive) {
      stageClipboardItem(0);
    }
    renderDockContent();
  }

  function stageClipboardItem(index) {
    if (index >= 0 && index < rapidQueue.length) {
      rapidIndex = index;
      const item = rapidQueue[index];
      copyToClipboardReliable(item.value);
      showToast(`📋 Copied [${item.label}: ${item.value}]. Press Ctrl+V in target field.`, 2500);
      renderDockContent();
    }
  }

  function advanceRapidQueue() {
    if (rapidIndex < rapidQueue.length - 1) {
      stageClipboardItem(rapidIndex + 1);
    } else {
      rapidIndex = rapidQueue.length;
      showToast("✓ All pilgrim fields pasted!", 3000);
      renderDockContent();
    }
  }

  // Global listener for native user paste events on form inputs
  document.addEventListener("paste", (e) => {
    if (!rapidPasteActive || rapidQueue.length === 0 || rapidIndex >= rapidQueue.length) return;
    const target = e.target;
    if (!target || target.closest("#ttd-floating-dock-container")) return;
    if (target.tagName !== "INPUT" && target.tagName !== "TEXTAREA") return;

    // Wait briefly so target-level anti-paste handlers (e.preventDefault()) complete first
    setTimeout(() => {
      if (e.defaultPrevented) return;
      if (!rapidPasteActive || rapidIndex >= rapidQueue.length) return;
      const currentItem = rapidQueue[rapidIndex];
      if (currentItem) {
        currentItem.completed = true;
        showToast(`✓ Pasted ${currentItem.label}! Staging next field...`, 1600);
        advanceRapidQueue();
      }
    }, 30);
  }, true);

  // Floating Toast Notification
  function showToast(text, duration = 2500) {
    let toast = document.getElementById("ttd-floating-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "ttd-floating-toast";
      toast.style.cssText = `
        position: fixed;
        bottom: 74px;
        right: 20px;
        background: #0f172a;
        color: #f8fafc;
        padding: 9px 15px;
        border-radius: 8px;
        font: 600 12px -apple-system, system-ui, sans-serif;
        box-shadow: 0 4px 14px rgba(0,0,0,0.25);
        z-index: 2147483647;
        pointer-events: none;
        transition: opacity 0.2s ease, transform 0.2s ease;
        opacity: 0;
        transform: translateY(6px);
      `;
      document.body.appendChild(toast);
    }
    toast.textContent = text;
    toast.style.opacity = "1";
    toast.style.transform = "translateY(0)";

    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(6px)";
    }, duration);
  }

  // Create or Toggle Floating Dock
  function injectFloatingDock() {
    if (document.getElementById("ttd-floating-dock-container")) return;

    const container = document.createElement("div");
    container.id = "ttd-floating-dock-container";
    container.style.cssText = `
      position: fixed;
      bottom: 18px;
      right: 18px;
      z-index: 2147483646;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    `;

    container.innerHTML = `
      <style>
        #ttd-dock-pill {
          background: #6d28d9;
          color: #ffffff;
          padding: 8px 14px;
          border-radius: 20px;
          box-shadow: 0 4px 14px rgba(109,40,217,0.35);
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 7px;
          font-weight: 700;
          font-size: 12px;
          transition: transform 0.15s ease, background 0.15s ease;
          user-select: none;
        }
        #ttd-dock-pill:hover {
          background: #5b21b6;
          transform: translateY(-1px);
        }
        #ttd-dock-panel {
          display: none;
          position: absolute;
          bottom: 45px;
          right: 0;
          width: 320px;
          max-height: 460px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          box-shadow: 0 10px 25px -5px rgba(0,0,0,0.15), 0 8px 10px -6px rgba(0,0,0,0.1);
          overflow: hidden;
          flex-direction: column;
        }
        .ttd-dock-header {
          background: #f8fafc;
          padding: 10px 14px;
          border-bottom: 1px solid #e2e8f0;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .ttd-dock-title {
          font-weight: 700;
          font-size: 13px;
          color: #0f172a;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .ttd-dock-body {
          padding: 10px 14px;
          overflow-y: auto;
          max-height: 380px;
        }
        .ttd-mode-banner {
          background: #ede9fe;
          border: 1px solid #ddd6fe;
          color: #5b21b6;
          padding: 6px 10px;
          border-radius: 7px;
          font-size: 11px;
          font-weight: 600;
          margin-bottom: 10px;
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .ttd-chip-list {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .ttd-chip-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 6px 9px;
          border-radius: 7px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          font-size: 11.5px;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .ttd-chip-row:hover {
          background: #f1f5f9;
          border-color: #cbd5e1;
        }
        .ttd-chip-row.active {
          background: #fdf4ff;
          border-color: #d946ef;
          box-shadow: 0 0 0 1px #d946ef;
        }
        .ttd-chip-row.completed {
          opacity: 0.65;
          background: #f0fdf4;
          border-color: #bbf7d0;
        }
        .ttd-chip-btn {
          background: #e2e8f0;
          border: none;
          border-radius: 5px;
          padding: 2px 7px;
          font-size: 10px;
          font-weight: 600;
          color: #334155;
          cursor: pointer;
        }
        .ttd-chip-btn:hover {
          background: #cbd5e1;
        }
        .ttd-type-assist-box {
          margin-top: 10px;
          padding: 8px 10px;
          background: #fffbeb;
          border: 1px solid #fde68a;
          border-radius: 7px;
          font-size: 11px;
        }
        .ttd-aadhaar-blocks {
          display: flex;
          gap: 6px;
          margin: 6px 0;
          font-family: monospace;
          font-weight: 700;
          font-size: 13px;
        }
        .ttd-aadhaar-chunk {
          background: #ffffff;
          padding: 3px 6px;
          border: 1px solid #cbd5e1;
          border-radius: 4px;
          letter-spacing: 1px;
        }
      </style>
      <div id="ttd-dock-panel">
        <div class="ttd-dock-header">
          <div class="ttd-dock-title">
            <span>🛕 TTD Assistant</span>
            <span style="font-size:10px;background:#ede9fe;color:#6d28d9;padding:1px 6px;border-radius:10px;">v3.4</span>
          </div>
          <button id="ttd-dock-close" style="background:none;border:none;cursor:pointer;font-size:14px;color:#64748b;">✕</button>
        </div>
        <div class="ttd-dock-body" id="ttd-dock-content">
          <div style="color:#64748b;font-size:11px;text-align:center;padding:15px 0;">
            No profiles loaded yet. Open extension popup or right-click to load.
          </div>
        </div>
      </div>
      <div id="ttd-dock-pill">
        <span>🛕 TTD Helper</span>
      </div>
    `;

    document.body.appendChild(container);

    const pill = document.getElementById("ttd-dock-pill");
    const panel = document.getElementById("ttd-dock-panel");
    const closeBtn = document.getElementById("ttd-dock-close");

    pill.addEventListener("click", () => {
      dockVisible = !dockVisible;
      panel.style.display = dockVisible ? "flex" : "none";
      if (dockVisible) {
        if (currentProfiles.length === 0) {
          loadStoredProfilesIntoDock((rows) => {
            if (!rows.length && typeof chrome !== "undefined" && chrome?.runtime?.sendMessage) {
              chrome.runtime.sendMessage({ type: "TTD_BG_GET_ROWS" }, (res) => {
                if (res?.rows?.length) {
                  currentProfiles = res.rows;
                  initRapidQueue(currentProfiles);
                } else {
                  renderDockContent();
                }
              });
            } else {
              renderDockContent();
            }
          });
        } else {
          renderDockContent();
        }
      }
    });

    closeBtn.addEventListener("click", () => {
      dockVisible = false;
      panel.style.display = "none";
    });
  }

  function ensureDockOpen() {
    injectFloatingDock();
    const panel = document.getElementById("ttd-dock-panel");
    if (panel) {
      panel.style.display = "flex";
      dockVisible = true;
      if (!currentProfiles || currentProfiles.length === 0) {
        loadStoredProfilesIntoDock(() => renderDockContent());
      } else {
        renderDockContent();
      }
    }
  }

  function loadStoredProfilesIntoDock(cb) {
    if (typeof chrome !== "undefined" && chrome?.storage?.local) {
      chrome.storage.local.get(["profiles", "selectedProfiles", "pilgrimCount"], (res) => {
        const allProfiles = res.profiles || [];
        const count = parseInt(res.pilgrimCount || "1", 10);
        const selected = res.selectedProfiles || [];
        const rows = [];
        for (let i = 0; i < count; i++) {
          const id = selected[i] || (allProfiles[i] ? allProfiles[i].id : allProfiles[0]?.id);
          const p = allProfiles.find(x => x.id === id) || allProfiles[i] || allProfiles[0] || null;
          if (p) rows.push(p);
        }
        const finalRows = rows.length ? rows : allProfiles;
        if (finalRows.length) {
          currentProfiles = finalRows;
          initRapidQueue(currentProfiles);
        }
        if (cb) cb(finalRows);
      });
    } else if (cb) {
      cb([]);
    }
  }

  function toggleDock() {
    injectFloatingDock();
    const panel = document.getElementById("ttd-dock-panel");
    if (!panel) return;
    dockVisible = !dockVisible;
    panel.style.display = dockVisible ? "flex" : "none";
    if (dockVisible) {
      if (!currentProfiles || currentProfiles.length === 0) {
        loadStoredProfilesIntoDock(() => renderDockContent());
      } else {
        renderDockContent();
      }
    }
  }

  function renderDockContent() {
    const content = document.getElementById("ttd-dock-content");
    if (!content) return;

    if (!currentProfiles || currentProfiles.length === 0) {
      content.innerHTML = `
        <div style="color:#64748b;font-size:11.5px;text-align:center;padding:20px 0;">
          No profiles loaded yet.<br>
          <button id="ttd-load-storage-btn" style="margin-top:8px;padding:4px 10px;background:#6d28d9;color:#fff;border:none;border-radius:6px;cursor:pointer;font-weight:600;font-size:11px;">
            Load Stored Profiles
          </button>
        </div>
      `;
      document.getElementById("ttd-load-storage-btn")?.addEventListener("click", () => {
        loadStoredProfilesIntoDock();
      });
      return;
    }

    let html = `
      <div class="ttd-mode-banner">
        <span>📋 Rapid Paste: <b>${rapidPasteActive ? "ON" : "OFF"}</b></span>
        <button id="ttd-toggle-rapid-mode" style="background:#fff;border:1px solid #c4b5fd;color:#5b21b6;padding:2px 7px;border-radius:5px;cursor:pointer;font-weight:700;font-size:10px;">
          ${rapidPasteActive ? "Disable" : "Enable"}
        </button>
      </div>
      <div style="font-size:11px;color:#64748b;margin-bottom:8px;">
        Use <b>Cmd+V / Ctrl+V</b> for Name &amp; Aadhaar. Type <b>Age</b> manually from the yellow badge:
      </div>
      <div class="ttd-chip-list">
    `;

    // Render pilgrims grouped with prominent Age badge + Name & Aadhaar Cmd+V queue chips
    currentProfiles.forEach((p, pIdx) => {
      const pNum = pIdx + 1;
      const ageTxt = p.age ? `${escapeHtml(p.age)}` : "?";
      const genderShort = p.gender ? escapeHtml(p.gender) : "";
      const pChips = rapidQueue
        .map((item, idx) => ({ item, idx }))
        .filter(({ item }) => item.pilgrim === pNum);

      html += `
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:7px 8px;display:flex;flex-direction:column;gap:5px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span style="font-size:11.5px;font-weight:700;color:#1e293b;">P${pNum} ${genderShort ? `(${genderShort})` : ""}</span>
            <span style="background:#fef3c7;color:#92400e;border:1px solid #f59e0b;border-radius:10px;padding:1px 8px;font-size:11px;font-weight:700;" title="Type this age manually into the Age box">
              Age: ${ageTxt}
            </span>
          </div>
      `;

      pChips.forEach(({ item, idx }) => {
        const isActive = idx === rapidIndex;
        const isDone = item.completed;
        const cls = isActive ? "active" : (isDone ? "completed" : "");
        const shortLabel = item.field === "name" ? "Name" : "Aadhaar";
        html += `
          <div class="ttd-chip-row ${cls}" data-idx="${idx}" style="background:#fff;">
            <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:190px;">
              <b>${shortLabel}</b>: <span style="color:#334155;">${escapeHtml(item.value)}</span>
            </div>
            <button class="ttd-chip-btn" data-copy-idx="${idx}">${isDone ? "✓ Copied" : (isActive ? "▶ Ready" : "Copy")}</button>
          </div>
        `;
      });

      html += `</div>`;
    });

    html += `</div>`;

    if (generalCopyItems.length > 0) {
      html += `
        <div style="margin-top:8px;padding-top:7px;border-top:1px dashed #cbd5e1;">
          <div style="font-size:10.5px;font-weight:700;color:#475569;margin-bottom:5px;">General Details (Click to copy)</div>
          <div style="display:flex;flex-wrap:wrap;gap:4px;">
      `;
      generalCopyItems.forEach((g) => {
        html += `
          <button class="ttd-gen-copy-btn" data-copy-val="${escapeHtml(g.value)}" data-copy-lbl="${escapeHtml(g.label)}" style="background:#f1f5f9;border:1px solid #cbd5e1;color:#334155;padding:3px 7px;border-radius:5px;font-size:10px;font-weight:600;cursor:pointer;">
            📋 ${escapeHtml(g.label)}: ${escapeHtml(g.value)}
          </button>
        `;
      });
      html += `</div></div>`;
    }

    // MODULE 3 Section: Type Assist & 4-Digit Aadhaar Viewer
    const aadhaarPilgrims = currentProfiles.filter(p => (p.defaultId || "Aadhaar Card").includes("Aadhaar") && p.idNumber);
    if (aadhaarPilgrims.length > 0) {
      html += `
        <div class="ttd-type-assist-box">
          <div style="font-weight:700;color:#92400e;display:flex;justify-content:space-between;align-items:center;">
            <span>⌨️ Type Assist (Anti-Paste)</span>
            <span style="font-size:10px;">Grouped 4-digits</span>
          </div>
      `;
      aadhaarPilgrims.forEach((p, idx) => {
        const raw = String(p.idNumber).replace(/\D/g, "");
        const g1 = raw.slice(0, 4) || "XXXX";
        const g2 = raw.slice(4, 8) || "XXXX";
        const g3 = raw.slice(8, 12) || "XXXX";
        html += `
          <div style="margin-top:6px;">
            <span style="font-weight:600;color:#451a03;">P${idx + 1} (${escapeHtml(p.name)}):</span>
            <div class="ttd-aadhaar-blocks">
              <span class="ttd-aadhaar-chunk">${g1}</span>
              <span class="ttd-aadhaar-chunk">${g2}</span>
              <span class="ttd-aadhaar-chunk">${g3}</span>
            </div>
            <button class="ttd-type-assist-btn" data-type-aadhaar="${raw}" style="background:#fef3c7;border:1px solid #f59e0b;color:#92400e;padding:2px 8px;border-radius:4px;cursor:pointer;font-size:10px;font-weight:600;">
              ⚡ Type Into Active Field
            </button>
          </div>
        `;
      });
      html += `</div>`;
    }

    content.innerHTML = html;

    content.querySelectorAll(".ttd-chip-row").forEach(el => {
      el.addEventListener("click", () => {
        const idx = parseInt(el.dataset.idx, 10);
        stageClipboardItem(idx);
      });
    });

    content.querySelectorAll(".ttd-chip-btn").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const idx = parseInt(btn.dataset.copyIdx, 10);
        stageClipboardItem(idx);
      });
    });

    content.querySelectorAll(".ttd-gen-copy-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const val = btn.dataset.copyVal;
        const lbl = btn.dataset.copyLbl;
        if (val) {
          copyToClipboardReliable(val);
          showToast(`📋 Copied ${lbl}: ${val}`, 2000);
        }
      });
    });

    document.getElementById("ttd-toggle-rapid-mode")?.addEventListener("click", () => {
      rapidPasteActive = !rapidPasteActive;
      showToast(`Rapid Paste Mode is now ${rapidPasteActive ? "ENABLED" : "DISABLED"}`);
      renderDockContent();
    });

    // MODULE 3: Preserve focus and type into the target form input
    content.querySelectorAll(".ttd-type-assist-btn").forEach(btn => {
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", async () => {
        const val = btn.dataset.typeAadhaar;
        const active = (!document.activeElement?.closest("#ttd-floating-dock-container") &&
          (document.activeElement?.tagName === "INPUT" || document.activeElement?.tagName === "TEXTAREA"))
          ? document.activeElement
          : lastFocusedInput;
        if (active && document.contains(active) && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) {
          await simulateTyping(active, val);
          showToast("✓ Typed 12-digit Aadhaar into field!", 2000);
        } else {
          showToast("Click inside the Aadhaar input field on the page first!", 3000);
        }
      });
    });
  }

  function escapeHtml(s) {
    return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  // =========================================================================
  // MODULE 3: TYPE ASSIST & SIMULATED TYPING ENGINE
  // =========================================================================

  async function simulateTyping(element, text) {
    if (!element || !text) return;
    element.removeAttribute("disabled");
    element.removeAttribute("readonly");
    element.disabled = false;
    element.focus();

    const proto = Object.getPrototypeOf(element);
    const valueSetter = Object.getOwnPropertyDescriptor(proto, "value")?.set ||
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;

    if (typeof element.select === "function") element.select();
    try { document.execCommand("delete", false); } catch { }
    if (element.value) {
      if (valueSetter) valueSetter.call(element, "");
      else element.value = "";
    }

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const keyEventInit = { key: char, code: `Digit${char}`, charCode: char.charCodeAt(0), keyCode: char.charCodeAt(0), bubbles: true, cancelable: true };

      element.dispatchEvent(new KeyboardEvent("keydown", keyEventInit));
      element.dispatchEvent(new KeyboardEvent("keypress", keyEventInit));

      const beforeLen = (element.value || "").length;
      try { document.execCommand("insertText", false, char); } catch { }
      if ((element.value || "").length === beforeLen) {
        const next = (element.value || "") + char;
        if (valueSetter) valueSetter.call(element, next);
        else element.value = next;
        element.dispatchEvent(new InputEvent("input", { inputType: "insertText", data: char, bubbles: true }));
      }
      element.dispatchEvent(new KeyboardEvent("keyup", keyEventInit));
    }

    element.dispatchEvent(new Event("change", { bubbles: true }));
    element.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  // Live Type Assist watcher for Aadhaar inputs
  document.addEventListener("input", (e) => {
    const el = e.target;
    if (!el || el.tagName !== "INPUT" || el.closest("#ttd-floating-dock-container")) return;
    const desc = getControlDescriptor(el);

    if (desc.includes("aadhaar") || desc.includes("id number") || desc.includes("photo id number")) {
      const digits = el.value.replace(/\D/g, "");
      if (digits.length === 12) {
        showToast("✓ 12-digit Aadhaar Complete!", 1500);
      }
    }
  }, true);

  // =========================================================================
  // AUTO-INITIALIZE IN-PAGE DOCK
  // =========================================================================
  injectFloatingDock();

  // =========================================================================
  // MESSAGE HANDLER FOR POPUP & BACKGROUND
  // =========================================================================
  if (typeof chrome !== "undefined" && chrome?.runtime?.onMessage) {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (msg?.type === "TTD_PING") {
        const detected = detectPilgrimRows();
        sendResponse({
          status: "PONG",
          isPilgrimPage: window.location.pathname.includes("pilgrim-details") || window.location.hash.includes("pilgrim-details"),
          rowsDetected: detected.length
        });
        return true;
      }

      if (msg?.type === "TTD_FILL_V3") {
        (async () => {
          try {
            const result = await run1ClickAutofill(msg.profiles || []);
            sendResponse(result);
          } catch (err) {
            sendResponse({
              success: false,
              message: "Autofill runtime error: " + err.message,
              diagnostics: {
                urlMatch: true,
                unfilledErrors: [err.message]
              }
            });
          }
        })();
        return true;
      }

      if (msg?.type === "TTD_TOGGLE_DOCK") {
        if (msg.profiles?.length) {
          currentProfiles = msg.profiles;
          initRapidQueue(currentProfiles);
        }
        ensureDockOpen();
        if (msg.text) showToast(msg.text, 3500);
        sendResponse({ ok: true });
        return true;
      }

      if (msg?.type === "TTD_SHOW_TOAST") {
        if (msg.profiles?.length) {
          currentProfiles = msg.profiles;
          initRapidQueue(currentProfiles);
        }
        if (msg.text) showToast(msg.text, 3000);
        sendResponse({ ok: true });
        return true;
      }

      if (msg?.type === "TTD_RAPID_ADVANCE") {
        advanceRapidQueue();
        sendResponse({ ok: true });
        return true;
      }
    });
  }

  // Storage-based action bus (cross-context support for offline practice and live pages)
  if (typeof chrome !== "undefined" && chrome?.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      if (changes.ttd_action?.newValue) {
        const action = changes.ttd_action.newValue;
        if (action.type === "TTD_FILL_V3") {
          run1ClickAutofill(action.profiles || []).then(result => {
            if (typeof chrome !== "undefined" && chrome?.storage?.local) {
              chrome.storage.local.set({ ttd_last_result: { ...result, ts: Date.now() } });
            }
          });
        } else if (action.type === "TTD_TOGGLE_DOCK") {
          if (action.profiles?.length) {
            currentProfiles = action.profiles;
            initRapidQueue(currentProfiles);
          }
          ensureDockOpen();
        } else if (action.type === "TTD_RAPID_ADVANCE") {
          advanceRapidQueue();
        }
      }
    });
  }

  // Global Engine Access
  window.__TTD_MULTI_ASSISTANT_LOADED__ = true;
  window.run1ClickAutofill = run1ClickAutofill;
  window.__TTD_ENGINE__ = {
    run1ClickAutofill,
    detectPilgrimRows,
    initRapidQueue,
    stageClipboardItem,
    advanceRapidQueue,
    ensureDockOpen,
    toggleDock
  };

})();
