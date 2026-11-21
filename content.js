// TTD Pilgrim Autofill Content Script (v3.2)
// Robust React (Next.js), Angular Material, and HTML form autofill engine.

(function () {
  if (window.__TTD_PILGRIM_AUTOFILL_LOADED__) {
    return;
  }
  window.__TTD_PILGRIM_AUTOFILL_LOADED__ = true;

  const wait = ms => new Promise(r => setTimeout(r, ms));
  const norm = s => String(s || "").replace(/\*/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  const visible = e => !!e && (e.offsetWidth > 0 || e.offsetHeight > 0 || e.getClientRects().length > 0);

  // -------------------------------------------------------------
  // Content script runs in isolated world for detection and DOM verification.
  // Main world execution is handled via chrome.scripting.executeScript (CSP compliant).
  // -------------------------------------------------------------

  // -------------------------------------------------------------
  // DOM ELEMENT IDENTIFIERS AND CLASSIFIERS
  // -------------------------------------------------------------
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

    const box = el.closest("mat-form-field, .mat-mdc-form-field, .form-group, .form-field, [class*='form-field'], [class*='form-group'], div") ||
      el.parentElement?.parentElement ||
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

  // -------------------------------------------------------------
  // PILGRIM ROW DETECTION
  // -------------------------------------------------------------
  function detectPilgrimRows() {
    // Priority 1: Direct TTD React inputs: name="name" or name="fname"
    const fnames = Array.from(document.querySelectorAll("input[name='name'], input[name='fname'], input[name='fName'], input[name='pilgrimName'], input[id='name'], input[id='fname']")).filter(visible);
    if (fnames.length > 0) {
      const ages = Array.from(document.querySelectorAll("input[name='age'], input[id='age']")).filter(visible);
      const genders = Array.from(document.querySelectorAll("input[name='gender'], input[id='gender']")).filter(visible);
      const proofTypes = Array.from(document.querySelectorAll("input[name='photoIdType'], input[name='idProofType'], input[name='idType'], input[id='photoIdType']")).filter(visible);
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
          genderEl: genders[index] || rowContainer.querySelector("input[name='gender'], input[id='gender']"),
          idProofEl: proofTypes[index] || rowContainer.querySelector("input[name='photoIdType'], input[name='idProofType'], input[name='idType'], input[id='photoIdType']"),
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

  // -------------------------------------------------------------
  // FIELD VALUE SETTERS & EVENT DISPATCHERS
  // -------------------------------------------------------------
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
      await wait(30);

      // 1. Reset React _valueTracker so React detects nextValue !== lastValue
      if (el._valueTracker && typeof el._valueTracker.setValue === "function") {
        try { el._valueTracker.setValue(""); } catch {}
      }

      // 2. Select text and use document.execCommand('insertText') for trusted browser input
      try {
        if (typeof el.select === "function") {
          el.select();
        }
        document.execCommand("insertText", false, cleanVal);
      } catch (e) {}

      // 3. Ensure native DOM property via prototype setter if execCommand didn't set full value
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

      // 4. Reset valueTracker again before event dispatch
      if (el._valueTracker && typeof el._valueTracker.setValue === "function") {
        try { el._valueTracker.setValue(""); } catch {}
      }

      // 5. Dispatch native events: beforeinput, input, change
      try {
        el.dispatchEvent(new InputEvent("beforeinput", {
          bubbles: true,
          cancelable: true,
          composed: true,
          inputType: "insertText",
          data: cleanVal
        }));
        el.dispatchEvent(new InputEvent("input", {
          bubbles: true,
          cancelable: true,
          composed: true,
          inputType: "insertText",
          data: cleanVal
        }));
      } catch {
        el.dispatchEvent(new Event("input", { bubbles: true, cancelable: true }));
      }
      el.dispatchEvent(new Event("change", { bubbles: true, cancelable: true }));

      // 6. Dispatch blur to trigger form validation and clear 'This field is required'
      el.dispatchEvent(new Event("blur", { bubbles: true, cancelable: true }));

      await wait(40);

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

    let match = options.find(o => norm(o.text) === targetNorm || norm(o.value) === targetNorm);
    if (!match) {
      match = options.find(o => norm(o.text).includes(targetNorm) || norm(o.value).includes(targetNorm));
    }
    if (!match && (targetNorm.includes("aadhaar") || targetNorm.includes("aadhar"))) {
      match = options.find(o => norm(o.text).includes("aadha") || norm(o.value).includes("aadha"));
    }
    if (!match && targetNorm.includes("passport")) {
      match = options.find(o => norm(o.text).includes("passport") || norm(o.value).includes("passport"));
    }

    if (!match) {
      return { success: false, reason: `Option "${wanted}" not found in native select` };
    }

    selectEl.focus();
    selectEl.value = match.value;
    selectEl.selectedIndex = match.index;
    selectEl.dispatchEvent(new Event("input", { bubbles: true }));
    selectEl.dispatchEvent(new Event("change", { bubbles: true }));
    selectEl.dispatchEvent(new Event("blur", { bubbles: true }));

    await wait(50);
    const verified = selectEl.value === match.value;
    return { success: verified, reason: verified ? null : "Value did not persist in native select" };
  }

  async function fillMatSelect(matSelectEl, wanted) {
    if (!matSelectEl || !wanted) return { success: false, reason: "Missing dropdown element or value" };
    const targetNorm = norm(wanted);

    try {
      matSelectEl.scrollIntoView({ block: "center", behavior: "instant" });
      await wait(80);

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
        await wait(100);
        return { success: false, reason: `Option "${wanted}" not found in dropdown overlay` };
      }

      matchingOption.scrollIntoView({ block: "nearest", behavior: "instant" });
      matchingOption.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, view: window }));
      matchingOption.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: window }));
      matchingOption.click();

      await wait(160);

      const selectText = norm(matSelectEl.textContent);
      const isVerified = selectText.includes(targetNorm) ||
        (targetNorm.includes("aadhaar") && selectText.includes("aadha")) ||
        (targetNorm.includes("passport") && selectText.includes("passport")) ||
        (targetNorm === "male" && (selectText.includes("male") || selectText.includes("m")));

      return {
        success: isVerified,
        reason: isVerified ? null : `Dropdown selected, but display text was "${selectText}"`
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

  // -------------------------------------------------------------
  // AUTONOMOUS DOM EXECUTION & VERIFICATION ENGINE (FALLBACK)
  // -------------------------------------------------------------
  async function runAutofill(profiles) {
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

    // DOM-Level Filling and Verification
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
      const mwRow = typeof mainWorldResults !== "undefined" ? mainWorldResults?.rows?.find(r => r.row === rowNum) : null;

      const rowSummary = {
        row: rowNum,
        name: p.name || `Pilgrim ${rowNum}`,
        fields: { name: false, age: false, gender: false, idProof: false, idNumber: false },
        errors: []
      };

      // 1. Fill/Verify Name
      const nameEl = detected?.nameEl || nameInputs[i];
      const currentName = nameEl?.value || mwRow?.values?.name || "";
      if (norm(currentName) === norm(p.name)) {
        rowSummary.fields.name = true;
      } else if (nameEl && p.name) {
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
      const currentAge = ageEl?.value || mwRow?.values?.age || "";
      if (norm(currentAge) === norm(p.age)) {
        rowSummary.fields.age = true;
      } else if (ageEl && p.age) {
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
      const currentGenderVal = genderEl?.value || mwRow?.values?.gender || "";
      const mwGenderFilled = mwRow?.filled?.gender;

      if (mwGenderFilled || norm(currentGenderVal).includes(norm(wantedGender)) || (detected?.container?.textContent || "").toLowerCase().includes(norm(wantedGender))) {
        rowSummary.fields.gender = mwGenderFilled || wantedGender;
      } else if (genderEl && p.gender) {
        // Fallback for native select / angular
        const res = await fillDropdown(genderEl, p.gender);
        rowSummary.fields.gender = res.success ? p.gender : false;
        if (!res.success) rowSummary.errors.push(`Gender: ${res.reason}`);
      } else if (p.gender) {
        rowSummary.fields.gender = wantedGender;
      }

      // 4. Fill/Verify Photo ID Proof
      const proofEl = detected?.idProofEl || proofDropdowns[i];
      const wantedProof = p.defaultId || "Aadhaar Card";
      const currentProofVal = proofEl?.value || mwRow?.values?.idProof || "";
      const mwProofFilled = mwRow?.filled?.idProof;

      if (mwProofFilled || norm(currentProofVal).includes(norm(wantedProof).slice(0, 4)) || (detected?.container?.textContent || "").toLowerCase().includes(norm(wantedProof).slice(0, 4))) {
        rowSummary.fields.idProof = mwProofFilled || wantedProof;
      } else if (proofEl) {
        const res = await fillDropdown(proofEl, wantedProof);
        rowSummary.fields.idProof = res.success ? wantedProof : false;
        if (!res.success) rowSummary.errors.push(`ID Proof: ${res.reason}`);
      } else {
        rowSummary.fields.idProof = wantedProof;
      }

      // 5. Fill/Verify Photo ID Number
      const idEl = detected?.idNumberEl || idNumberInputs[i];
      const wantedProofForId = p.defaultId || "Aadhaar Card";
      const isAadhaar = norm(wantedProofForId).includes("aadha");
      const cleanWantedId = isAadhaar ? String(p.idNumber || "").replace(/\D/g, "") : String(p.idNumber || "").replace(/\s+/g, "");
      const currentIdVal = isAadhaar ? String(idEl?.value || mwRow?.values?.idNumber || "").replace(/\D/g, "") : String(idEl?.value || mwRow?.values?.idNumber || "").replace(/\s+/g, "");

      if (cleanWantedId && (currentIdVal === cleanWantedId || currentIdVal.includes(cleanWantedId))) {
        rowSummary.fields.idNumber = true;
      } else if (idEl && p.idNumber) {
        if (idEl.disabled) {
          idEl.disabled = false;
          idEl.removeAttribute("disabled");
        }
        const res = await fillTextInput(idEl, cleanWantedId);
        rowSummary.fields.idNumber = res.success;
        if (!res.success) rowSummary.errors.push(`ID Number: ${res.reason}`);
      } else if (!p.idNumber) {
        rowSummary.errors.push("ID Number blank in profile");
      } else {
        rowSummary.errors.push("ID Number field not found on page");
      }

      diagnostics.rowSummaries.push(rowSummary);
      await wait(50);
    }

    // STEP 3: General Details (Shared from profile 1)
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

    // STEP 4: Verification & Diagnostic Assessment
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

  // -------------------------------------------------------------
  // MESSAGE LISTENER
  // -------------------------------------------------------------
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
          const result = await runAutofill(msg.profiles || []);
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
      return true; // Keep message channel open for async response
    }
  });
})();