<div align="center">

<img src="icons/icon128.png" alt="FAP News Notifier" width="76" height="76" />

# FAP News Notifier

**Không còn bỏ lỡ thông báo FAP Đại học FPT — nhận cảnh báo tức thì và bản tin gọn đẹp ngay trong Gmail.**

[![Latest Release](https://img.shields.io/github/v/release/DUNG4529/fap-news-notifier?color=F37021&style=flat-square)](https://github.com/DUNG4529/fap-news-notifier/releases/latest)
[![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![Edge Compatible](https://img.shields.io/badge/Edge-Compatible-0078D7?style=flat-square&logo=microsoftedge&logoColor=white)](https://github.com/DUNG4529/fap-news-notifier/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-16a34a?style=flat-square)](LICENSE)

[English](README.md) · **Tiếng Việt**

[Tải bản ZIP mới nhất](https://github.com/DUNG4529/fap-news-notifier/releases/latest) · [Cài đặt nhanh](#-cài-đặt-nhanh) · [Tính năng](#-tính-năng-nổi-bật) · [Tự host Relay](#-tự-chạy-email-relay-riêng-tùy-chọn)

</div>

---

## ✨ Tính năng nổi bật

| Tính năng | Trải nghiệm thực tế |
| :--- | :--- |
| **Thông báo tức thì** | Hiện thông báo nổi trên Chrome/Windows ngay khi có tin mới lúc bạn mở FAP. |
| **Bản tin Email gọn đẹp** | Gửi đầy đủ nội dung bài viết, ảnh đúng thứ tự gốc và danh sách tệp/thư mục đính kèm — tiện đọc trên điện thoại hoặc nhờ Gemini trong Gmail tóm tắt. |
| **Không gửi trùng** | Tách rõ **Unsent News** và mục thu gọn **Sent History**, hỗ trợ bấm **Send Unsent** hoặc **Send / Resend** từng bài bất cứ lúc nào. |
| **Lọc chuyên mục trực tiếp** | Bật/tắt Đào tạo, Khảo thí, Tài chính, Chung, Dịch vụ SV, Khác — lọc ngay cả thông báo lẫn danh sách trong popup. |
| **Cài xong dùng ngay** | Hỗ trợ cả giao diện FAP mới và cũ — tự nhận địa chỉ email hiển thị trên trang chủ FAP, vẫn cho phép đổi email hoặc webhook riêng trong *System Settings*. |

---

## 🚀 Cài đặt nhanh

> Chạy mượt trên **Google Chrome**, **Microsoft Edge**, **Brave** và các trình duyệt nhân Chromium.

1. Tải file `fap-news-notifier-*.zip` mới nhất tại [**Releases**](https://github.com/DUNG4529/fap-news-notifier/releases/latest) và giải nén.
2. Mở `chrome://extensions/` (hoặc `edge://extensions/`).
3. Bật **Developer mode** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
4. Nhấn **Load unpacked** (Tải tiện ích đã giải nén) và chọn thư mục vừa giải nén.
5. Ghim **FAP News Notifier** lên thanh công cụ và đăng nhập FAP như bình thường — thế là xong!

---

## ⚙️ Thao tác & Cài đặt

- **Scan now** — Quét lại ngay thông báo từ tab FAP đang mở.
- **Unsent News / Sent History** — Tin chưa gửi nằm gọn ở trên; mở *Sent History* khi cần xem lại hoặc gửi lại tin cũ.
- **Category Filters** *(mặc định thu gọn)* — Bật sẵn tất cả chuyên mục; bấm mở để lọc theo nhu cầu.
- **System Settings** *(mặc định thu gọn)* — Đổi email người nhận, dán Webhook URL riêng (Apps Script / Discord / n8n), test thông báo/email hoặc xóa cache cục bộ.

---

## 🔧 Tự chạy Email Relay riêng (Tùy chọn)

<details>
<summary>Bấm để xem hướng dẫn cài Google Apps Script trong 1 phút</summary>

Mặc định tiện ích dùng chung một relay miễn phí. Nếu bạn muốn tự dùng tài khoản gửi thư riêng:

1. Mở [script.google.com](https://script.google.com) → **Dự án mới (New project)**.
2. Copy mã trong [`apps-script/Code.gs`](apps-script/Code.gs) dán vào và lưu (`Ctrl+S`).
3. Bấm **Triển khai (Deploy)** → **Tùy chọn triển khai mới** → chọn **Ứng dụng web (Web app)**:
   - **Thực thi dưới tên:** `Tôi`
   - **Người có quyền truy cập:** `Bất kỳ ai`
4. Dán link `/exec` vào **▸ System Settings → Custom Webhook URL** và nhấn **Save**.

</details>

---

## 📌 Lưu ý

Đây là tiện ích không chính thức do sinh viên tự làm nhằm hỗ trợ học tập, không trực thuộc Đại học FPT. Tiện ích chạy cục bộ trên trình duyệt, chỉ đọc thông báo trên trang FAP mà chính bạn mở và không bao giờ truy cập hay lưu mật khẩu của bạn.

## 📄 Giấy phép

Phát hành theo giấy phép [MIT](LICENSE).
