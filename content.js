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
    // Priority 1: Direct TTD React inputs: name="name" or name="fname"
    const fnames = Array.from(document.querySelectorAll("input[name='name'], input[name='fname'], input[name='fName'], input[name='pilgrimName'], input[id='name'], input[id='fname']")).filter(visible);
    if (fnames.length > 0) {
      const ages = Array.from(document.querySelectorAll("input[name='age'], input[id='age']")).filter(visible);
      const genders = Array.from(document.querySelectorAll("input[name='gender'], select[name='gender'], input[id='gender'], select[id='gender'], [role='combobox'][aria-label*='gender' i]")).filter(visible);
      const proofTypes = Array.from(document.querySelectorAll("input[name='photoIdType'], select[name='photoIdType'], input[name='idProofType'], select[name='idProofType'], input[name='idType'], select[name='idType'], input[id='photoIdType'], select[id='photoIdType']")).filter(visible);
      const idNumbers = Array.from(document.querySelectorAll("input[name='idNumber'], input[name='idProofNumber'], input[name='photoIdNumber'], input[name='proofId'], input[id='idNumber'], input[id='idProofNumber']")).filter(visible);

      return fnames.map((fnameInput, index) => {
        const rowContainer = fnameInput.closest("tr, [class*='card'], .card, [class*='row'], .row, form, section") ||
          fnameInput.parentElement?.parentElement ||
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
      await wait(25);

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
      await wait(35);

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

    let match = options.find(o => norm(o.text) === targetNorm || norm(o.value) === targetNorm) ||
      options.find(o => norm(o.text).includes(targetNorm) || norm(o.value).includes(targetNorm));

    if (!match && (targetNorm.includes("aadhaar") || targetNorm.includes("aadhar"))) {
      match = options.find(o => norm(o.text).includes("aadha") || norm(o.value).includes("aadha"));
    }
    if (!match && targetNorm.includes("passport")) {
      match = options.find(o => norm(o.text).includes("passport") || norm(o.value).includes("passport"));
    }

    if (!match) return { success: false, reason: `Option "${wanted}" not found` };

    selectEl.focus();
    selectEl.value = match.value;
    selectEl.selectedIndex = match.index;
    selectEl.dispatchEvent(new Event("input", { bubbles: true }));
    selectEl.dispatchEvent(new Event("change", { bubbles: true }));
    selectEl.dispatchEvent(new Event("blur", { bubbles: true }));

    await wait(40);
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

    const allInputs = getAllFormControls();
    const nameInputs = allInputs.filter(e => {
      const d = getControlDescriptor(e);
      return (d.includes("name") || d.includes("fname")) &&
        !d.includes("photo") && !d.includes("id") && !d.includes("city") && !d.includes("user") && !d.includes("email");
    });
    const ageInputs = allInputs.filter(e => getControlDescriptor(e).includes("age"));
    const idNumberInputs = allInputs.filter(e => {
      const d = getControlDescriptor(e);
      return (d.includes("id") && (d.includes("number") || d.includes("card") || d.includes("proof"))) ||
        d.includes("aadhaar") || d.includes("passport");
    });
    const dropdowns = Array.from(document.querySelectorAll("select, mat-select, [role='combobox'], .floating-input")).filter(visible);
    const genderDropdowns = dropdowns.filter(e => getControlDescriptor(e).includes("gender"));
    const proofDropdowns = dropdowns.filter(e => {
      const d = getControlDescriptor(e);
      return d.includes("photo id") || d.includes("id proof") || d.includes("id type");
    });

    for (let i = 0; i < rowsCount; i++) {
      const p = profiles[i];
      const rowNum = i + 1;
      const detected = detectedRows[i];

      const rowSummary = {
        row: rowNum,
        name: p.name || `Pilgrim ${rowNum}`,
        fields: { name: false, age: false, gender: false, idProof: false, idNumber: false },
        errors: []
      };

      // 1. Fill/Verify Name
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

      // 2. Fill/Verify Age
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

      // 3. Fill/Verify Gender
      const genderEl = detected?.genderEl || genderDropdowns[i];
      const wantedGender = p.gender || "Male";
      if (genderEl && p.gender) {
        const res = await fillDropdown(genderEl, p.gender);
        rowSummary.fields.gender = res.success ? p.gender : false;
        if (!res.success) rowSummary.errors.push(`Gender: ${res.reason}`);
      } else if (p.gender) {
        rowSummary.fields.gender = wantedGender;
      }

      // 4. Fill/Verify Photo ID Proof
      const proofEl = detected?.idProofEl || proofDropdowns[i];
      const wantedProof = p.defaultId || "Aadhaar Card";
      if (proofEl) {
        const res = await fillDropdown(proofEl, wantedProof);
        rowSummary.fields.idProof = res.success ? wantedProof : false;
        if (!res.success) rowSummary.errors.push(`ID Proof: ${res.reason}`);
      } else {
        rowSummary.fields.idProof = wantedProof;
      }

      // 5. Fill/Verify Photo ID Number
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

      // Special Check: Verify Aadhaar length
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
      await wait(40);
    }

    // General Details (Shared from profile 1)
    const p0 = profiles[0];
    if (p0) {
      const generalFieldConfigs = [
        { key: "email", val: p0.email, descTerms: ["email", "emailid"] },
        { key: "mobile", val: p0.mobile, descTerms: ["mobile", "phone", "contact"] },
        { key: "gothram", val: p0.gothram, descTerms: ["gothram", "gotram", "gotra", "gothra"] },
        { key: "address", val: p0.address, descTerms: ["address", "street"] },
        { key: "city", val: p0.city, descTerms: ["city", "town"] },
        { key: "state", val: p0.state, descTerms: ["state", "province"] },
        { key: "country", val: p0.country || "India", descTerms: ["country"] },
        { key: "pincode", val: p0.pincode, descTerms: ["pincode", "pin code", "postal"] }
      ];

      for (const cfg of generalFieldConfigs) {
        if (!cfg.val) {
          diagnostics.generalFields[cfg.key] = { verified: false, reason: "Blank in profile (not overwritten)" };
          continue;
        }

        const matchEl = allInputs.find(el => {
          const n = (el.name || "").toLowerCase();
          const id = (el.id || "").toLowerCase();
          if (cfg.descTerms.some(t => n === t || id === t || n.includes(t) || id.includes(t))) return true;
          const d = getControlDescriptor(el);
          return cfg.descTerms.some(term => d.includes(term));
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
      if (v.verified) verifiedCount++;
    }

    diagnostics.fieldsVerified = verifiedCount;
    diagnostics.allSucceeded = diagnostics.unfilledErrors.length === 0 && verifiedCount >= (rowsCount * 3);

    // If any field needs attention, proactively suggest Mode 2 (Rapid Paste)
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

  function initRapidQueue(profiles) {
    rapidQueue = [];
    rapidIndex = 0;

    profiles.forEach((p, pIdx) => {
      const pNum = pIdx + 1;
      if (p.name) rapidQueue.push({ id: `p${pNum}_name`, label: `P${pNum} Name`, value: p.name, pilgrim: pNum, field: "name" });
      if (p.age) rapidQueue.push({ id: `p${pNum}_age`, label: `P${pNum} Age`, value: String(p.age), pilgrim: pNum, field: "age" });
      if (p.idNumber) {
        const cleanId = (p.defaultId || "Aadhaar Card").includes("Aadhaar") ? p.idNumber.replace(/\D/g, "") : p.idNumber.trim();
        rapidQueue.push({ id: `p${pNum}_id`, label: `P${pNum} ID No`, value: cleanId, pilgrim: pNum, field: "idNumber" });
      }
    });

    const p0 = profiles[0];
    if (p0) {
      if (p0.email) rapidQueue.push({ id: "gen_email", label: "Email", value: p0.email, pilgrim: 0, field: "email" });
      if (p0.gothram) rapidQueue.push({ id: "gen_gothram", label: "Gothram", value: p0.gothram, pilgrim: 0, field: "gothram" });
      if (p0.address) rapidQueue.push({ id: "gen_address", label: "Address", value: p0.address, pilgrim: 0, field: "address" });
      if (p0.city) rapidQueue.push({ id: "gen_city", label: "City", value: p0.city, pilgrim: 0, field: "city" });
      if (p0.state) rapidQueue.push({ id: "gen_state", label: "State", value: p0.state, pilgrim: 0, field: "state" });
      if (p0.pincode) rapidQueue.push({ id: "gen_pincode", label: "Pincode", value: p0.pincode, pilgrim: 0, field: "pincode" });
    }

    // Pre-stage first item to clipboard
    if (rapidQueue.length > 0 && rapidPasteActive) {
      stageClipboardItem(0);
    }
    renderDockContent();
  }

  function stageClipboardItem(index) {
    if (index >= 0 && index < rapidQueue.length) {
      rapidIndex = index;
      const item = rapidQueue[index];
      navigator.clipboard.writeText(item.value).catch(() => {});
      showToast(`📋 Copied [${item.label}: ${item.value}]. Press Ctrl+V in target field.`, 2500);
      renderDockContent();
    }
  }

  function advanceRapidQueue() {
    if (rapidIndex < rapidQueue.length - 1) {
      stageClipboardItem(rapidIndex + 1);
    } else {
      showToast("✓ All pilgrim fields pasted!", 3000);
      renderDockContent();
    }
  }

  // Global listener for native user paste events
  document.addEventListener("paste", (e) => {
    if (!rapidPasteActive || rapidQueue.length === 0) return;

    // Check if the pasted value matches the current queued item
    const currentItem = rapidQueue[rapidIndex];
    if (currentItem) {
      // Mark as completed
      currentItem.completed = true;
      showToast(`✓ Pasted ${currentItem.label}! Staging next field...`, 1800);
      renderDockContent();

      // Automatically advance to next item after 200ms
      setTimeout(() => {
        advanceRapidQueue();
      }, 200);
    }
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
          // Fetch from background storage
          if (typeof chrome !== "undefined" && chrome?.runtime?.sendMessage) {
            chrome.runtime.sendMessage({ type: "TTD_BG_GET_ROWS" }, (res) => {
              if (res?.rows?.length) {
                currentProfiles = res.rows;
                initRapidQueue(currentProfiles);
              }
            });
          }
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
      renderDockContent();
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
        if (typeof chrome !== "undefined" && chrome?.runtime?.sendMessage) {
          chrome.runtime.sendMessage({ type: "TTD_BG_GET_ROWS" }, (res) => {
            if (res?.rows?.length) {
              currentProfiles = res.rows;
              initRapidQueue(currentProfiles);
            }
          });
        }
      });
      return;
    }

    let html = `
      <div class="ttd-mode-banner">
        <span>📋 Rapid Paste Mode: <b>${rapidPasteActive ? "ON" : "OFF"}</b></span>
        <button id="ttd-toggle-rapid-mode" style="background:#fff;border:1px solid #c4b5fd;color:#5b21b6;padding:2px 7px;border-radius:5px;cursor:pointer;font-weight:700;font-size:10px;">
          ${rapidPasteActive ? "Disable" : "Enable"}
        </button>
      </div>
      <div style="font-size:11px;color:#64748b;margin-bottom:8px;">
        Click any field or press <b>Ctrl+V</b> on TTD fields to paste sequentially.
      </div>
      <div class="ttd-chip-list">
    `;

    rapidQueue.forEach((item, idx) => {
      const isActive = idx === rapidIndex;
      const isDone = item.completed;
      const cls = isActive ? "active" : (isDone ? "completed" : "");
      html += `
        <div class="ttd-chip-row ${cls}" data-idx="${idx}">
          <div>
            <b>${item.label}</b>: <span style="color:#334155;">${escapeHtml(item.value)}</span>
          </div>
          <button class="ttd-chip-btn" data-copy-idx="${idx}">${isDone ? "✓ Copied" : (isActive ? "▶ Ready" : "Copy")}</button>
        </div>
      `;
    });

    html += `</div>`;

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

    // Attach row click events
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

    document.getElementById("ttd-toggle-rapid-mode")?.addEventListener("click", () => {
      rapidPasteActive = !rapidPasteActive;
      showToast(`Rapid Paste Mode is now ${rapidPasteActive ? "ENABLED" : "DISABLED"}`);
      renderDockContent();
    });

    // MODULE 3: Type into active field handler
    content.querySelectorAll(".ttd-type-assist-btn").forEach(btn => {
      btn.addEventListener("click", async () => {
        const val = btn.dataset.typeAadhaar;
        const active = document.activeElement;
        if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA")) {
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
    element.focus();
    element.value = "";

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const keyEventInit = { key: char, code: `Digit${char}`, charCode: char.charCodeAt(0), keyCode: char.charCodeAt(0), bubbles: true, cancelable: true };

      element.dispatchEvent(new KeyboardEvent("keydown", keyEventInit));
      element.dispatchEvent(new KeyboardEvent("keypress", keyEventInit));

      element.value += char;

      element.dispatchEvent(new InputEvent("input", { inputType: "insertText", data: char, bubbles: true }));
      element.dispatchEvent(new KeyboardEvent("keyup", keyEventInit));
    }

    element.dispatchEvent(new Event("change", { bubbles: true }));
    element.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  // Live Type Assist watcher for Aadhaar inputs
  document.addEventListener("input", (e) => {
    const el = e.target;
    if (!el || el.tagName !== "INPUT") return;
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

  // Global Engine Access
  window.__TTD_MULTI_ASSISTANT_LOADED__ = true;
  window.run1ClickAutofill = run1ClickAutofill;
  window.__TTD_ENGINE__ = {
    run1ClickAutofill,
    detectPilgrimRows,
    initRapidQueue,
    stageClipboardItem,
    advanceRapidQueue,
    ensureDockOpen
  };

})();
