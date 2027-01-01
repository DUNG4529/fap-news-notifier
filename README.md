# FAP News Notifier (Chrome Extension - Manifest V3)

Lightweight, zero-dependency Vanilla JS/HTML/CSS Chrome Extension that automatically monitors announcements on **FPT University FAP** (`https://fap.fpt.edu.vn/`), sends desktop notifications, and forwards **full announcement content + attachments** straight to your **Email** (ready for Gemini summarization) or custom **Discord / n8n** webhooks.

## Features
- **True Zero-Configuration**: Just install the extension and log into FAP! It **automatically detects your student email** right from the FAP homepage and delivers new announcements straight to your inbox via the built-in Gmail relay (you can still override the email or use your own Apps Script / Discord / n8n webhook under *System Settings*).
- **Supports both New & Classic FAP UI**: Works on `https://fap.fpt.edu.vn/` (Latest News), `/News` table, and classic `Student.aspx` / `CmsFAP/News.aspx`.
- **Full Article Content & Attachments**: Automatically fetches full announcement text and attachment links (PDFs, Docs, Google Forms, Drive links) using your active logged-in FAP session.
- **Smart Sent Memory (`sentEmailIds`)**:
  - Separates **Unsent News** (orange bar) from collapsible **Sent History** (green bar, hidden by default).
  - Never duplicates already-sent announcements; supports **Send Unsent** and per-item **Send / Resend**.
- **Collapsible Category Filters**: All enabled by default (Academic, Exam, Finance, General, Student Services, Other).

## Installation (Load Unpacked)
1. Download or clone this repository.
2. Open Chrome → `chrome://extensions/` → enable **Developer mode**.
3. Click **Load unpacked** and select the `fap-news-notifier` folder.
4. Open `https://fap.fpt.edu.vn/` and sign in — your email is auto-detected and new announcements will be captured and emailed automatically!

## Self-Hosting Your Own Email Relay (Optional)
If you prefer your own private Google Apps Script relay (higher quota / dedicated sender), copy [`apps-script/Code.gs`](apps-script/Code.gs) to [script.google.com](https://script.google.com), deploy as a Web App (`Execute as: Me`, `Who has access: Anyone`), and paste the `/exec` URL into **▸ System Settings**.

## License
MIT
