# FAP News Notifier (Chrome Extension - Manifest V3)

Lightweight, zero-dependency Vanilla JS/HTML/CSS Chrome Extension that automatically monitors announcements on **FPT University FAP** (`https://fap.fpt.edu.vn/`), sends desktop notifications, and forwards **full announcement content + attachments** straight to your **Gmail** (ready for Gemini summarization) or **Discord / n8n** webhooks.

## Features
- **Supports both New & Classic FAP UI**: Automatically scrapes `https://fap.fpt.edu.vn/` (Latest News), `/News` table, and classic `Student.aspx` / `CmsFAP/News.aspx` pages without forcing background SSO logins.
- **Full Article Content Extraction**: Automatically fetches the full announcement body and attachment links (PDFs, Docs, Google Forms, Drive links) using your active logged-in FAP session.
- **Smart Sent Memory (`sentEmailIds`)**:
  - Splits announcements cleanly into **Unsent News** (orange indicator) and collapsible **Sent History** (green indicator, hidden by default).
  - Never duplicates already-sent announcements; failed deliveries stay unflagged for automatic retry.
  - Supports **Send Unsent**, per-item **Send / Resend**, and **First-run baseline seeding** (no spam on fresh install).
- **Category Filters**: Collapsible filter (all enabled by default) for Academic, Exam, Finance, General, Student Services, and Other.
- **Privacy-First**: 100% local in your browser (`chrome.storage.local`). Optional Gmail forwarding runs on your own private Google Apps Script account — no third-party server ever sees your FAP data.

## Installation (Load Unpacked)
1. Download or clone this repository.
2. Open Chrome and navigate to `chrome://extensions/`.
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the `fap-news-notifier` folder.
5. Pin **FAP News Notifier** to your Chrome toolbar.

## Optional: Auto-Forward Full Announcements to Gmail (1-Minute Free Setup)
Receive a clean digest email whenever new FAP announcements appear so you can read them on mobile or summarize them with Gemini in Gmail:

1. Go to [https://script.google.com](https://script.google.com) using your Gmail account and click **New project**.
2. Copy the entire contents of [`apps-script/Code.gs`](apps-script/Code.gs) into the editor and save (`Ctrl+S`).
3. Click **Deploy** → **New deployment** → select type **Web app**:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
4. Click **Deploy**, authorize `MailApp.sendEmail` for your own Google account, and copy the **Web app URL** (`https://script.google.com/macros/s/.../exec`).
5. Open the **FAP News Notifier** popup → expand **Email / Webhook Settings** → paste the URL → click **Save** → click **Test Sample**.

> **Security Tip:** Keep your personal Apps Script Web App URL private; never commit it to a public repository.

## Debugging
- **Inspect scraped items on FAP**: Open `https://fap.fpt.edu.vn/`, press `F12` → Console → run `__fapNewsDebug()`.
- **Inspect Service Worker logs**: Go to `chrome://extensions/` → click **Inspect views: service worker** under FAP News Notifier.
- **Reset cache**: Click **Reset Seen Cache** in the popup to clear seen/sent history and re-seed from scratch.

## License
MIT
