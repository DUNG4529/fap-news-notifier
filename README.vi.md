# FAP News Notifier (Chrome Extension - Manifest V3)

[English](README.md) | **Tiếng Việt**

Chrome Extension nhẹ, viết thuần Vanilla JS/HTML/CSS (không cần build) giúp tự động theo dõi thông báo mới trên hệ thống **FAP Đại học FPT** (`https://fap.fpt.edu.vn/`), hiển thị thông báo Windows/Chrome và tự động gửi **đầy đủ nội dung bài viết, ảnh đúng vị trí gốc và tệp/thư mục đính kèm** về thẳng **Email** của bạn (sẵn sàng để Gemini trong Gmail tóm tắt).

## Tính năng chính
- **0 bước cấu hình (Zero-Configuration):** Chỉ cần cài extension và đăng nhập FAP — hệ thống **tự động nhận diện email sinh viên** ngay trên trang chủ FAP và gửi tin mới về hộp thư qua Gmail relay tích hợp sẵn.
- **Hỗ trợ cả giao diện FAP mới & FAP cũ:** Hoạt động tốt trên trang chủ `https://fap.fpt.edu.vn/` (*Tin tức mới nhất / Latest news*), bảng `/News`, và giao diện cổ điển `Student.aspx` / `CmsFAP/News.aspx`.
- **Trích xuất trọn vẹn nội dung, ảnh & đính kèm:**
  - Tự tải đầy đủ nội dung chi tiết bài viết bằng chính phiên đăng nhập FAP đang mở (không dùng `fetch` ép đăng nhập ngầm).
  - Tự trích xuất ảnh trong bài (kể cả poster/lịch thi nằm sau Cloudflare/SSO của FAP) và hiển thị **đúng vị trí gốc giữa các đoạn văn** trong email.
  - Tách riêng khung **Attachments & Folders** gọn gàng theo loại (`📁 Folder`, `📝 Form`, `📕 PDF`, `📊 Sheet`, `📄 Document`, `🗜️ Archive`, `📎 File`).
- **Bộ nhớ cờ đã gửi thông minh (`sentEmailIds`):**
  - Tách rõ **Unsent News** (vạch cam) và mục thu gọn **Sent History** (vạch xanh lá, ẩn mặc định).
  - Tuyệt đối không gửi trùng tin đã gửi; tin bị lỗi mạng sẽ giữ nguyên trạng thái chưa gửi để tự thử lại.
  - Hỗ trợ nút **Send Unsent** (tôn trọng bộ lọc chuyên mục) và nút **Send / Resend** riêng cho từng tin.
- **Bộ lọc chuyên mục trực tiếp (Live Category Filters):** Thu gọn mặc định (tick sẵn tất cả) gồm *Academic, Exam, Finance, General, Student Services, Other* — lọc tức thì cả danh sách **Unsent News** lẫn **Sent History**.

## Cài đặt nhanh (20 giây — không cần Git)
1. Tải file `fap-news-notifier-*.zip` mới nhất tại [**GitHub Releases**](https://github.com/DUNG4529/fap-news-notifier/releases/latest) và giải nén ra một thư mục.
2. Mở Chrome (hoặc Edge) và truy cập `chrome://extensions/`.
3. Bật **Developer mode** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
4. Nhấn **Load unpacked** (Tải tiện ích đã giải nén) và chọn thư mục vừa giải nén.
5. Ghim icon **FAP News Notifier** lên thanh công cụ và đăng nhập `https://fap.fpt.edu.vn/` — email sinh viên sẽ tự động được nhận diện và các tin mới sẽ tự gửi về Gmail!

## Điều khiển thủ công & Cài đặt
- **Scan now:** Quét lại ngay lập tức các tab FAP đang mở.
- **Send Unsent / Send / Resend:** Chủ động gửi các tin chưa gửi hoặc gửi lại một bài cụ thể từ **Sent History**.
- **▸ Category Filters:** Bật/tắt các chuyên mục muốn hiển thị và nhận thông báo/email.
- **▸ System Settings:**
  - Đổi **Recipient Email** nếu bạn muốn gửi thông báo sang một địa chỉ email khác.
  - Tùy chọn **Custom Webhook URL** (tự dùng Google Apps Script riêng, Discord Webhook hoặc n8n).
  - Các nút tiện ích: **Test Email**, **Test Notification**, và **Reset Seen Cache**.

## Tự host Email Relay riêng (Tùy chọn)
Extension có sẵn Gmail relay dùng chung miễn phí (theo hạn mức gửi/ngày của Google). Nếu bạn muốn tự chạy relay riêng cho cá nhân hoặc lớp học:
1. Mở [script.google.com](https://script.google.com) → tạo **Dự án mới (New project)**.
2. Copy toàn bộ mã trong [`apps-script/Code.gs`](apps-script/Code.gs) dán vào và lưu (`Ctrl+S`).
3. Bấm **Triển khai (Deploy)** → **Tùy chọn triển khai mới (New deployment)** → chọn **Ứng dụng web (Web app)** (`Thực thi dưới tên: Tôi`, `Người có quyền truy cập: Bất kỳ ai`).
4. Copy URL `/exec` dán vào **▸ System Settings** → **Custom Webhook URL** → bấm **Save**.

## Kiểm tra & Debug
- Mở trang FAP, bấm `F12` → tab **Console** → gõ `__fapNewsDebug()` để xem các tin extension vừa quét được.
- Vào `chrome://extensions/` → bấm **Inspect views: service worker** để xem log chạy ngầm.

## Giấy phép
[MIT](LICENSE)
