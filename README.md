# FAP News Notifier

**English** | [Tiếng Việt](README.vi.md)

A lightweight Chrome/Edge extension that helps FPT University students keep track of new announcements on FAP and receive clean email digests (handy for reading on mobile or summarizing with Gemini in Gmail).

## What it does
- **Instant desktop alerts** whenever a new announcement appears while you browse FAP.
- **Clean email digests** with full announcement text, inline images in their original order, and organized links to attachments or shared folders.
- **Unsent & Sent views** so you never receive duplicate emails, with one-click manual **Send / Resend** whenever you need it.
- **Category filters** (Academic, Exam, Finance, General, Student Services, Other) that filter both notifications and the popup list live.
- **Works out of the box** on both the new and classic FAP layouts — automatically picks up your student email from the FAP homepage, or lets you set any email/webhook under *System Settings*.

## Quick Install
1. Download the latest `fap-news-notifier-*.zip` from [**Releases**](https://github.com/DUNG4529/fap-news-notifier/releases/latest) and unzip it.
2. Open `chrome://extensions/` (or `edge://extensions/`).
3. Enable **Developer mode** (top right).
4. Click **Load unpacked** and select the unzipped folder.
5. Open FAP and sign in as usual — new announcements will be tracked automatically.

## Optional: Self-Host Your Own Email Relay
By default, email forwarding uses a shared free relay. If you prefer a dedicated personal sender:
1. Open [script.google.com](https://script.google.com) → **New project**.
2. Paste [`apps-script/Code.gs`](apps-script/Code.gs) and save (`Ctrl+S`).
3. Click **Deploy** → **New deployment** → **Web app** (`Execute as: Me`, `Who has access: Anyone`).
4. Paste the `/exec` URL into **▸ System Settings → Custom Webhook URL** and click **Save**.

## Disclaimer
This is an unofficial, student-made utility created for personal convenience and is not affiliated with FPT University. It runs locally in your browser, only reads announcements on FAP pages you open yourself, and never accesses or stores your password.

## License
[MIT](LICENSE)
