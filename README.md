# FAP News Notifier (Chrome Extension - Manifest V3)

**English** | [Tiếng Việt](README.vi.md)

Lightweight, zero-dependency Vanilla JS/HTML/CSS Chrome Extension that monitors announcements on **FPT University FAP** (`https://fap.fpt.edu.vn/`), sends desktop notifications, and automatically forwards **full announcement content, inline images, and attachments/folders** straight to your **Email** (ready for Gemini summarization in Gmail).

## Features
- **True Zero-Configuration**: Install the extension and log into FAP — it **automatically detects your student email** right from the FAP homepage and delivers new announcements to your inbox via the built-in Gmail relay.
- **Supports New & Classic FAP UI**: Works on `https://fap.fpt.edu.vn/` (Latest News), `/News` table, and classic `Student.aspx` / `CmsFAP/News.aspx`.
- **Full Content, In-Place Images & Attachments**:
  - Fetches full announcement text using your active logged-in FAP session (no background SSO login tricks).
  - Extracts embedded announcement images (including FAP-hosted posters behind SSO/Cloudflare) and renders them **in their exact original position** inside the email.
  - Organizes shared folders and files into a dedicated **Attachments & Folders** card (`Folder`, `Form`, `PDF`, `Sheet`, `Document`, `Archive`, `File`).
- **Smart Sent Memory (`sentEmailIds`)**:
  - Splits announcements into **Unsent News** (orange bar) and collapsible **Sent History** (green bar, hidden by default).
  - Never duplicates already-sent announcements; failed sends stay unflagged for retry.
  - Supports **Send Unsent** (respecting active filters) and per-item **Send / Resend**.
- **Live Category Filters**: Collapsible filter (all enabled by default) for Academic, Exam, Finance, General, Student Services, and Other — filters both **Unsent News** and **Sent History** live.

## Quick Install (20 Seconds — No Git Needed)
1. Download the latest `fap-news-notifier-*.zip` from [**GitHub Releases**](https://github.com/DUNG4529/fap-news-notifier/releases/latest) and extract it to a folder.
2. Open Chrome (or Edge) and go to `chrome://extensions/`.
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the extracted folder.
5. Pin **FAP News Notifier** to your toolbar and log into `https://fap.fpt.edu.vn/` — your student email is auto-detected and new announcements will be captured and emailed automatically!

## Manual Controls & Settings
- **Scan now**: Re-scans open FAP tabs immediately.
- **Send Unsent / Send / Resend**: Manually email unsent items or re-send any specific announcement from **Sent History**.
- **▸ Category Filters**: Toggle which announcement categories appear in the popup and trigger notifications/emails.
- **▸ System Settings**:
  - Override the auto-detected **Recipient Email** if you want emails sent to another address.
  - Optional **Custom Webhook URL** (your own Google Apps Script, Discord Webhook, or n8n endpoint).
  - **Test Email**, **Test Notification**, and **Reset Seen Cache**.

## Self-Hosting Your Own Email Relay (Optional)
The extension includes a shared free Gmail relay out of the box (subject to Google's daily quota). If you want a dedicated personal relay:
1. Open [script.google.com](https://script.google.com) → **New project**.
2. Paste [`apps-script/Code.gs`](apps-script/Code.gs) and save (`Ctrl+S`).
3. Click **Deploy** → **New deployment** → **Web app** (`Execute as: Me`, `Who has access: Anyone`).
4. Copy the `/exec` URL into **▸ System Settings** → **Custom Webhook URL** → **Save**.

## Debugging
- Run `__fapNewsDebug()` in DevTools Console (`F12`) on any FAP page to inspect extracted announcements.
- Click **Inspect views: service worker** on `chrome://extensions/` to view background logs.

## License
[MIT](LICENSE)
