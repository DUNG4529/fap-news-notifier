# FAP News Notifier

[English](README.md) | **Tiếng Việt**

Tiện ích Chrome/Edge gọn nhẹ giúp sinh viên Đại học FPT theo dõi thông báo mới trên FAP và nhận bản tin tổng hợp qua email (tiện đọc trên điện thoại hoặc nhờ Gemini trong Gmail tóm tắt nhanh).

## Tiện ích mang lại
- **Thông báo tức thì trên máy tính** mỗi khi có tin mới lúc bạn mở FAP.
- **Gửi bản tin gọn đẹp về Gmail** kèm đầy đủ nội dung, hình ảnh đúng thứ tự trong bài và danh sách tệp/thư mục đính kèm.
- **Tách riêng tin chưa gửi & lịch sử đã gửi** giúp tránh nhận thư trùng lặp, đồng thời hỗ trợ bấm **Send / Resend** thủ công bất cứ lúc nào.
- **Lọc nhanh theo chuyên mục** (Đào tạo, Khảo thí, Tài chính, Chung, Dịch vụ SV, Khác) áp dụng trực tiếp cho cả thông báo lẫn danh sách trong popup.
- **Cài xong dùng ngay** trên cả giao diện FAP mới và cũ — tự nhận địa chỉ email hiển thị trên trang chủ FAP (hoặc bạn có thể đổi email / webhook riêng trong mục *System Settings*).

## Cài đặt nhanh
1. Tải file `fap-news-notifier-*.zip` mới nhất tại [**Releases**](https://github.com/DUNG4529/fap-news-notifier/releases/latest) và giải nén.
2. Mở `chrome://extensions/` (hoặc `edge://extensions/`).
3. Bật **Developer mode** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
4. Nhấn **Load unpacked** (Tải tiện ích đã giải nén) và chọn thư mục vừa giải nén.
5. Mở FAP và đăng nhập như bình thường — các thông báo mới sẽ tự động được theo dõi.

## Tùy chọn: Tự chạy Email Relay riêng
Mặc định tiện ích dùng chung một relay miễn phí. Nếu bạn muốn tự dùng tài khoản gửi thư riêng:
1. Mở [script.google.com](https://script.google.com) → **Dự án mới (New project)**.
2. Copy mã trong [`apps-script/Code.gs`](apps-script/Code.gs) dán vào và lưu (`Ctrl+S`).
3. Bấm **Triển khai (Deploy)** → **Tùy chọn triển khai mới** → **Ứng dụng web (Web app)** (`Thực thi dưới tên: Tôi`, `Người có quyền truy cập: Bất kỳ ai`).
4. Dán link `/exec` vào **▸ System Settings → Custom Webhook URL** và nhấn **Save**.

## Lưu ý
Đây là tiện ích không chính thức do sinh viên tự làm nhằm hỗ trợ học tập, không trực thuộc Đại học FPT. Tiện ích chạy cục bộ trên trình duyệt, chỉ đọc thông báo trên trang FAP mà chính bạn mở và không bao giờ truy cập hay lưu mật khẩu của bạn.

## Giấy phép
[MIT](LICENSE)
