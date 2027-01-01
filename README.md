<div align="center">

<img src="icons/icon128.png" alt="FAP News Notifier" width="76" height="76" />

# FAP News Notifier

**Never miss an FPT University FAP announcement again — desktop alerts & clean email digests right in your inbox.**

[![Latest Release](https://img.shields.io/github/v/release/DUNG4529/fap-news-notifier?color=F37021&style=flat-square)](https://github.com/DUNG4529/fap-news-notifier/releases/latest)
[![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![Edge Compatible](https://img.shields.io/badge/Edge-Compatible-0078D7?style=flat-square&logo=microsoftedge&logoColor=white)](https://github.com/DUNG4529/fap-news-notifier/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-16a34a?style=flat-square)](LICENSE)

**English** · [Tiếng Việt](README.vi.md)

[Download Latest ZIP](https://github.com/DUNG4529/fap-news-notifier/releases/latest) · [Quick Install](#-quick-install) · [Features](#-highlights) · [Self-Host Relay](#-self-host-your-own-email-relay-optional)

</div>

---

## ✨ Highlights

| Feature | What you get |
| :--- | :--- |
| **Desktop Alerts** | Instant Chrome/Windows notifications whenever a new announcement appears on FAP. |
| **Clean Email Digests** | Full announcement text, inline images in their original order, and organized links to attachments & shared folders — ready for mobile reading or Gemini summarization in Gmail. |
| **Zero Duplicate Spam** | Separates **Unsent News** from collapsible **Sent History**, with one-click **Send Unsent** and per-item **Send / Resend**. |
| **Live Category Filters** | Filter Academic, Exam, Finance, General, Student Services, and Other live across both notifications and popup lists. |
| **Zero-Config Setup** | Works on both the new and classic FAP layouts — automatically picks up your student email from the FAP homepage, with optional override in *System Settings*. |

---

## 🚀 Quick Install

> Works on **Google Chrome**, **Microsoft Edge**, **Brave**, and other Chromium browsers.

1. Download the latest `fap-news-notifier-*.zip` from [**Releases**](https://github.com/DUNG4529/fap-news-notifier/releases/latest) and unzip it.
2. Open `chrome://extensions/` (or `edge://extensions/`).
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the unzipped folder.
5. Pin **FAP News Notifier** to your toolbar and sign in to FAP as usual — you're all set!

---

## ⚙️ Controls & Settings

- **Scan now** — Manually refresh announcements from your open FAP tab.
- **Unsent News / Sent History** — View pending items at the top; expand *Sent History* to review or resend past announcements.
- **Category Filters** *(collapsed by default)* — All categories enabled by default; toggle any category to filter immediately.
- **System Settings** *(collapsed by default)* — Change the recipient email, set a custom Webhook URL (Apps Script / Discord / n8n), test notifications/emails, or reset local cache.

---

## 🔧 Self-Host Your Own Email Relay (Optional)

<details>
<summary>Click to expand 1-minute Google Apps Script setup</summary>

By default, email forwarding uses a shared free relay. If you prefer a dedicated personal sender:

1. Open [script.google.com](https://script.google.com) → **New project**.
2. Copy the code from [`apps-script/Code.gs`](apps-script/Code.gs) into the editor and save (`Ctrl+S`).
3. Click **Deploy** → **New deployment** → select **Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
4. Copy the generated `/exec` URL into **▸ System Settings → Custom Webhook URL** and click **Save**.

</details>

---

## 📌 Disclaimer

This is an unofficial, student-made utility built for personal convenience and is not affiliated with FPT University. It runs locally in your browser, only reads announcements on FAP pages you open yourself, and never accesses or stores your password.

## 📄 License

Distributed under the [MIT License](LICENSE).
