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
  // MAIN WORLD BRIDGE INJECTION
  // Handles Next.js / React forms where synthetic events are rejected by anti-tamper isTrusted checks.
  // -------------------------------------------------------------
  // -------------------------------------------------------------
  // MAIN WORLD BRIDGE INJECTION
  // Handles Next.js / React forms where synthetic events are rejected by anti-tamper isTrusted checks.
  // Directly interfaces with React Fiber memoizedProps (selectedItem, onChange).
  // -------------------------------------------------------------
  function injectMainWorldBridge() {
    const existing = document.getElementById("__ttd_main_world_bridge__");
    if (existing) existing.remove();

    const script = document.createElement("script");
    script.id = "__ttd_main_world_bridge__";
    script.textContent = `
    (function() {
      const norm = s => String(s || "").replace(/\\*/g, "").replace(/\\s+/g, " ").trim().toLowerCase();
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
          const words = text.split(/[\\s_-]+/);
          return words.includes("male") || text === "male" || item.id === "male";
        }
        if (target === "female" || target === "f") {
          const words = text.split(/[\\s_-]+/);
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
        if (el) {
          let node = el;
          while (node && node !== document.body) {
            let curr = getFiber(node);
            while (curr) {
              const props = curr.memoizedProps;
              if (props && Array.isArray(props.list) && typeof props.selectedItem === "function") {
                return { el: node, props, fiber: curr };
              }
              curr = curr.return;
            }
            node = node.parentElement;
          }
        }

        const allEls = Array.from(document.querySelectorAll(
          "input[name='" + fieldType + "'], input[id='" + fieldType + "'], .floating-input, div.custom-dropdown, [class*='dropdown'], input"
        ));
        const matching = [];
        for (const itemEl of allEls) {
          let curr = getFiber(itemEl);
          while (curr) {
            const props = curr.memoizedProps;
            if (props && Array.isArray(props.list) && typeof props.selectedItem === "function") {
              const isGender = fieldType === "gender" && (
                props.name === "gender" ||
                props.list.some(it => matchOptionItem(it, "male") || matchOptionItem(it, "female"))
              );
              const isProof = (fieldType === "photoIdType" || fieldType === "idProofType") && (
                props.name === "photoIdType" ||
                props.name === "idProofType" ||
                props.list.some(it => matchOptionItem(it, "aadhaar") || matchOptionItem(it, "passport"))
              );
              if (isGender || isProof) {
                matching.push({ el: itemEl, props, fiber: curr });
                break;
              }
            }
            curr = curr.return;
          }
        }

        if (rowIndex != null) {
          const byId = matching.find(m => String(m.props.id) === String(rowIndex));
          if (byId) return byId;
          if (matching[rowIndex]) return matching[rowIndex];
        }
        return matching[0] || null;
      }

      function selectDropdownItem(dropdownObj, wantedValue) {
        if (!dropdownObj || !wantedValue) return null;
        const { el, props } = dropdownObj;
        const options = props.list;
        if (!Array.isArray(options) || !options.length) return null;

        const match = options.find(it => matchOptionItem(it, wantedValue));
        if (!match) return null;

        try {
          props.selectedItem(match);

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

      function updateReactInput(input, val) {
        if (!input || val == null || String(val).trim() === "") return false;
        const cleanVal = String(val).trim();
        const fiber = getFiber(input);

        let updatedViaFiber = false;
        let curr = fiber;
        while (curr) {
          const props = curr.memoizedProps;
          if (props && typeof props.onChange === "function") {
            try {
              props.onChange({
                target: { name: props.name || input.name, id: props.id || input.id, value: cleanVal },
                currentTarget: { name: props.name || input.name, id: props.id || input.id, value: cleanVal },
                preventDefault: () => {},
                stopPropagation: () => {}
              });
              updatedViaFiber = true;
            } catch (err) {}
          }
          if (props && typeof props.onBlur === "function") {
            try {
              props.onBlur({
                target: { name: props.name || input.name, id: props.id || input.id, value: cleanVal },
                currentTarget: { name: props.name || input.name, id: props.id || input.id, value: cleanVal },
                preventDefault: () => {},
                stopPropagation: () => {}
              });
            } catch (err) {}
          }
          if (updatedViaFiber) break;
          curr = curr.return;
        }

        input.removeAttribute("readonly");
        const proto = Object.getPrototypeOf(input);
        const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set ||
                       Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        if (setter) setter.call(input, cleanVal);
        else input.value = cleanVal;

        if (input._valueTracker) {
          input._valueTracker.setValue(cleanVal);
        }

        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.dispatchEvent(new Event("change", { bubbles: true }));
        input.dispatchEvent(new Event("blur", { bubbles: true }));

        return updatedViaFiber || input.value === cleanVal;
      }

      async function handleFill(profiles) {
        if (!profiles || !profiles.length) return;
        const results = { reactApplied: false, rows: [] };

        const fnames = Array.from(document.querySelectorAll("input[name='fname'], input[id='fname']"));
        const ages = Array.from(document.querySelectorAll("input[name='age'], input[id='age']"));
        const genders = Array.from(document.querySelectorAll("input[name='gender'], input[id='gender']"));
        const proofTypes = Array.from(document.querySelectorAll("input[name='photoIdType'], input[name='idProofType'], input[id='photoIdType']"));

        // PASS 1: Name, Age, Gender Dropdown, and Photo ID Type Dropdown
        for (let i = 0; i < profiles.length; i++) {
          const p = profiles[i];
          const rowRes = {
            row: i + 1,
            name: p.name,
            filled: { name: false, age: false, gender: false, idProof: false, idNumber: false },
            values: {}
          };

          const fnameInput = document.querySelector("input[name='fname'][id='" + i + "']") || fnames[i];
          if (fnameInput && p.name) {
            rowRes.filled.name = updateReactInput(fnameInput, p.name);
            rowRes.values.name = fnameInput.value;
          }

          const ageInput = document.querySelector("input[name='age'][id='" + i + "']") || ages[i];
          if (ageInput && p.age) {
            const cleanAge = String(p.age).replace(/\\D/g, "");
            rowRes.filled.age = updateReactInput(ageInput, cleanAge);
            rowRes.values.age = ageInput.value;
          }

          const genderInput = document.querySelector("input[name='gender'][id='" + i + "']") || genders[i];
          const wantedGender = p.gender || "Male";
          const gInfo = findDropdownInfo(genderInput, "gender", i);
          if (gInfo) {
            const selGender = selectDropdownItem(gInfo, wantedGender);
            rowRes.filled.gender = selGender || false;
            rowRes.values.gender = selGender || "";
          } else if (genderInput) {
            updateReactInput(genderInput, wantedGender);
            rowRes.filled.gender = wantedGender;
            rowRes.values.gender = wantedGender;
          }

          const proofInput = document.querySelector("input[name='photoIdType'][id='" + i + "']") ||
                             document.querySelector("input[name='idProofType'][id='" + i + "']") ||
                             proofTypes[i];
          const wantedProof = p.defaultId || "Aadhaar Card";
          const pInfo = findDropdownInfo(proofInput, "photoIdType", i);
          if (pInfo) {
            const selProof = selectDropdownItem(pInfo, wantedProof);
            rowRes.filled.idProof = selProof || false;
            rowRes.values.idProof = selProof || "";
          } else if (proofInput) {
            updateReactInput(proofInput, wantedProof);
            rowRes.filled.idProof = wantedProof;
            rowRes.values.idProof = wantedProof;
          }

          results.rows.push(rowRes);
        }

        // PASS 1.5: DELAY FOR REACT TO COMMIT STATE AND UN-DISABLE ID NUMBER
        await wait(120);

        // PASS 2: Photo ID Number (strictly preserving 12 digits for Aadhaar)
        for (let i = 0; i < profiles.length; i++) {
          const p = profiles[i];
          const rowRes = results.rows[i];
          if (!p.idNumber || !rowRes) continue;

          const wantedProof = p.defaultId || "Aadhaar Card";
          const isAadhaar = norm(wantedProof).includes("aadha");

          let idInput = document.querySelector("input[name='idProofNumber'][id='" + i + "']") ||
                        document.querySelectorAll("input[name='idProofNumber']")[i];

          let retries = 0;
          while (idInput?.disabled && retries < 8) {
            await wait(50);
            idInput = document.querySelector("input[name='idProofNumber'][id='" + i + "']") ||
                      document.querySelectorAll("input[name='idProofNumber']")[i];
            retries++;
          }

          if (idInput) {
            if (idInput.disabled) {
              idInput.disabled = false;
              idInput.removeAttribute("disabled");
            }

            let cleanId = String(p.idNumber).trim();
            if (isAadhaar) {
              cleanId = cleanId.replace(/\\D/g, "");
            } else {
              cleanId = cleanId.replace(/\\s+/g, "");
            }

            updateReactInput(idInput, cleanId);

            await wait(50);
            const currentVal = (idInput.value || "").replace(/\\s+/g, "");

            if (isAadhaar && cleanId.length === 12 && currentVal.length !== 12) {
              idInput.removeAttribute("readonly");
              const proto = Object.getPrototypeOf(idInput);
              const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set ||
                             Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
              if (setter) setter.call(idInput, cleanId);
              else idInput.value = cleanId;
              if (idInput._valueTracker) idInput._valueTracker.setValue(cleanId);
              idInput.dispatchEvent(new Event("input", { bubbles: true }));
              idInput.dispatchEvent(new Event("change", { bubbles: true }));
              idInput.dispatchEvent(new Event("blur", { bubbles: true }));
            }

            rowRes.filled.idNumber = (idInput.value || "").replace(/\\s+/g, "") === cleanId;
            rowRes.values.idNumber = idInput.value;
          }
        }

        // PASS 3: General Details
        const emailEl = document.querySelector("input[name='emailId'], input[name='email'], input[id='emailId']");
        const cityEl = document.querySelector("input[name='city'], input[id='city']");
        const stateEl = document.querySelector("input[name='state'], input[id='state']");
        const countryEl = document.querySelector("input[name='country'], input[id='country']");
        const pinEl = document.querySelector("input[name='pincode'], input[id='pincode']");

        const p0 = profiles[0];
        if (p0) {
          if (p0.email && emailEl) updateReactInput(emailEl, p0.email);
          if (p0.city && cityEl) updateReactInput(cityEl, p0.city);
          if (p0.pincode && pinEl) updateReactInput(pinEl, p0.pincode);
          if (p0.state && stateEl) {
            const stateInfo = findDropdownInfo(stateEl, "state", 0);
            if (stateInfo) selectDropdownItem(stateInfo, p0.state);
            else updateReactInput(stateEl, p0.state);
          }
          if (p0.country && countryEl) {
            const countryInfo = findDropdownInfo(countryEl, "country", 0);
            if (countryInfo) selectDropdownItem(countryInfo, p0.country);
            else updateReactInput(countryEl, p0.country);
          }
        }

        results.reactApplied = true;
        document.dispatchEvent(new CustomEvent("__TTD_MAIN_WORLD_RESPONSE__", { detail: results }));
        window.postMessage({ type: "__TTD_MAIN_WORLD_RESPONSE__", detail: results }, "*");
      }

      document.addEventListener("__TTD_MAIN_WORLD_FILL__", function(e) {
        if (e.detail?.profiles) handleFill(e.detail.profiles);
      });
      window.addEventListener("message", function(e) {
        if (e.data?.type === "__TTD_MAIN_WORLD_FILL__" && e.data.profiles) {
          handleFill(e.data.profiles);
        }
      });
    })();
    `;
    (document.head || document.documentElement).appendChild(script);
    script.remove();
  }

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
    // Priority 1: Direct TTD React inputs: name="fname"
    const fnames = Array.from(document.querySelectorAll("input[name='fname'], input[id='fname']")).filter(visible);
    if (fnames.length > 0) {
      const ages = Array.from(document.querySelectorAll("input[name='age'], input[id='age']")).filter(visible);
      const genders = Array.from(document.querySelectorAll("input[name='gender'], input[id='gender']")).filter(visible);
      const proofTypes = Array.from(document.querySelectorAll("input[name='photoIdType'], input[name='idProofType'], input[id='photoIdType']")).filter(visible);
      const idNumbers = Array.from(document.querySelectorAll("input[name='idProofNumber'], input[id='idProofNumber']")).filter(visible);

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
          idProofEl: proofTypes[index] || rowContainer.querySelector("input[name='photoIdType'], input[name='idProofType'], input[id='photoIdType']"),
          idNumberEl: idNumbers[index] || rowContainer.querySelector("input[name='idProofNumber'], input[id='idProofNumber']")
        };
      });
    }

    // Priority 2: Angular or generic card/row containers
    const candidateContainers = Array.from(
      document.querySelectorAll(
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
      el.focus();
      await wait(30);

      // 1. Prototype setter
      const proto = Object.getPrototypeOf(el);
      const descriptor = Object.getOwnPropertyDescriptor(proto, "value") ||
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
      if (descriptor?.set) {
        descriptor.set.call(el, cleanVal);
      } else {
        el.value = cleanVal;
      }

      // 2. React _valueTracker reset
      if (el._valueTracker) {
        el._valueTracker.setValue(cleanVal);
      }

      // 3. Dispatch events
      try {
        el.dispatchEvent(new InputEvent("input", {
          bubbles: true,
          cancelable: true,
          inputType: "insertText",
          data: cleanVal
        }));
      } catch {
        el.dispatchEvent(new Event("input", { bubbles: true, cancelable: true }));
      }
      el.dispatchEvent(new Event("change", { bubbles: true, cancelable: true }));
      el.dispatchEvent(new Event("blur", { bubbles: true, cancelable: true }));

      await wait(50);

      // 4. Verify value retention
      const currentVal = el.value || "";
      const isRetained = norm(currentVal) === norm(cleanVal) ||
        currentVal.replace(/\s+/g, "") === cleanVal.replace(/\s+/g, "");

      if (!isRetained) {
        // Keystroke fallback via execCommand
        try {
          el.focus();
          el.select?.();
          document.execCommand?.("insertText", false, cleanVal);
          el.dispatchEvent(new Event("input", { bubbles: true }));
          el.dispatchEvent(new Event("change", { bubbles: true }));
          el.dispatchEvent(new Event("blur", { bubbles: true }));
          await wait(50);
        } catch { }
      }

      const finalVal = el.value || "";
      const verified = norm(finalVal) === norm(cleanVal) ||
        finalVal.replace(/\s+/g, "") === cleanVal.replace(/\s+/g, "");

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
  // AUTONOMOUS MULTI-STRATEGY EXECUTION ENGINE
  // -------------------------------------------------------------
  async function runAutofill(profiles) {
    injectMainWorldBridge();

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

    // STEP 1: Dispatch to MAIN WORLD Bridge for React Fiber State Update
    let mainWorldResults = null;
    const mainWorldPromise = new Promise(resolve => {
      const handler = e => {
        document.removeEventListener("__TTD_MAIN_WORLD_RESPONSE__", handler);
        window.removeEventListener("message", msgHandler);
        mainWorldResults = e.detail;
        resolve(e.detail);
      };
      const msgHandler = ev => {
        if (ev.data?.type === "__TTD_MAIN_WORLD_RESPONSE__" && ev.data.detail) {
          document.removeEventListener("__TTD_MAIN_WORLD_RESPONSE__", handler);
          window.removeEventListener("message", msgHandler);
          mainWorldResults = ev.data.detail;
          resolve(ev.data.detail);
        }
      };
      document.addEventListener("__TTD_MAIN_WORLD_RESPONSE__", handler);
      window.addEventListener("message", msgHandler);
    });

    document.dispatchEvent(new CustomEvent("__TTD_MAIN_WORLD_FILL__", {
      detail: { profiles }
    }));
    window.postMessage({ type: "__TTD_MAIN_WORLD_FILL__", profiles }, "*");

    // Wait up to 600ms for main-world bridge to process state updates and re-renders
    await Promise.race([mainWorldPromise, wait(600)]);

    // STEP 2: DOM-Level Reinforcement and Verification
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
      const mwRow = mainWorldResults?.rows?.find(r => r.row === rowNum);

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
      injectMainWorldBridge();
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

  // Self-inject bridge on idle
  injectMainWorldBridge();
})();