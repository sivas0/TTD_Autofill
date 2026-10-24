# TTD Pilgrim Autofill Local

A Chrome Extension (Manifest V3) designed to quickly and reliably autofill pilgrim details on the Tirumala Tirupati Devasthanams (TTD) Special Entry Darshan (SED) booking portal:
`https://ttdevasthanams.ap.gov.in/pilgrim-details`

## Features

- **Local Storage:** Save up to multiple pilgrim profiles securely in your browser's local storage.
- **Import / Export:** Export saved profiles to a JSON file and import them anytime.
- **Multi-Pilgrim Support:** Assign profiles for 1 to 6 pilgrims.
- **React 18 Fiber State Sync:** Directly interfaces with TTD's Next.js React components (`fname`, `age`, `gender`, `photoIdType`, `idProofNumber`).
- **Aadhaar 12-Digit Preservation:** Ensures all 12 digits of Aadhaar numbers are properly formatted, passed to TTD's input validation handlers, and retained without truncation.
- **Built-in Diagnostics:** Real-time feedback and verification reporting for every field.

## Installation

1. Clone or download this repository.
2. Open Chrome and navigate to `chrome://extensions/`.
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the folder containing these files.

## Usage

1. Open the extension popup, create or import your pilgrim profiles, and click **Save profile**.
2. Navigate to the TTD Special Entry Darshan booking page and proceed to the **Pilgrim Details** step.
3. Open the extension popup, choose the number of pilgrims, assign profiles to each row, and click **Autofill pilgrims**.
4. Review the verified fields and proceed with booking.
