# TTD Pilgrim Autofill & Multi-Mode Assistant (v3.4.0)

A lightweight, private Chrome Extension (Manifest V3) equipped with a **3-in-1 Multi-Method Assistant** designed to quickly, reliably, and ethically assist with filling devotee details on the Tirumala Tirupati Devasthanams (TTD) booking portal:
`https://ttdevasthanams.ap.gov.in/pilgrim-details`

---

## The 3 Independent Operating Modes

1. **⚡ Mode 1: 1-Click Fast Autofill (Primary Engine)**
   - Injects directly into TTD's React (Next.js) DOM in ~0.3 seconds.
   - Synchronizes with React Fiber state (`_valueTracker`, prototype setters, `DataTransfer` paste event simulation).
   - Fills all visible Pilgrim Rows (Name, Age, Gender, Photo ID Proof, ID Number) and General Details (Email, Mobile, Gothram, Address, City, State, Country, Pincode).
   - If any field fails verification (e.g., Aadhaar 0 digits or React wipeout), seamlessly directs you to Mode 2.

2. **📋 Mode 2: In-Page Floating "Rapid Paste" Dock (Anti-Bot Immune)**
   - Modeled after proven rapid-clipboard extensions.
   - A discreet floating button (`🛕 TTD Helper`) sits on the bottom-right of the TTD portal.
   - **Rapid Auto-Advancing Clipboard:** When you press `Ctrl+V` (`Cmd+V` on Mac) into a field, the extension detects the paste, displays a green checkmark `✓`, and **automatically copies the next field** (Name → Age → Aadhaar → Next Pilgrim) to your clipboard!
   - 100% bypasses all bot detection and React clearing because `Ctrl+V` generates genuine browser events (`isTrusted: true`).

3. **⌨️ Mode 3: Type Assist & 4-Digit Aadhaar Helper (Anti-Paste Bypass)**
   - Designed for routes that block pasting (such as Srivani Trust darshan via `onpaste="return false;"`).
   - Displays 12-digit Aadhaar numbers formatted into clean 4-digit groups (`XXXX  XXXX  XXXX`).
   - Real-time Type Assist watcher checks your typing and verifies the full 12 digits as you type.
   - Includes a "⚡ Type Into Active Field" simulated keystroke assistant.

---

## Core Guarantees & Privacy

- **100% Local-First Storage:** All pilgrim profiles are stored exclusively on your device (`chrome.storage.local`). Zero telemetry, zero analytics, zero external servers.
- **Never Auto-Submits:** The extension strictly assists with data entry and **never** automatically clicks "Continue", "Submit", solves CAPTCHAs, or triggers OTPs.
- **Right-Click Context Menu & Shortcuts:** 
  - Right-click any TTD input → `⚡ 1-Click Autofill Form` or `📋 Toggle Rapid Paste Dock`.
  - Keyboard shortcuts: `Alt+A` to autofill, `Alt+D` to toggle the in-page dock.
- **Offline Practice Simulator:** Test all 3 modes anytime on the included `test_page.html` without waiting for quotas to open.

---

## Installation

1. Clone or download this repository.
2. Open Google Chrome and go to `chrome://extensions/`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the `/TTD_Autofill-main` directory.
5. Click the extension icon, configure your profiles, and you are ready!
