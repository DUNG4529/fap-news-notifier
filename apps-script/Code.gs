/**
 * FAP News Notifier -> Tự động gửi thông báo FAP mới về Gmail
 *
 * Cách cài đặt (1 lần duy nhất, ~1 phút, miễn phí 100%):
 * 1. Truy cập https://script.google.com -> bấm "Dự án mới" (New project).
 * 2. Xóa code mặc định, dán toàn bộ file này vào và nhấn Lưu (Ctrl+S).
 * 3. Bấm "Triển khai" (Deploy) -> "Tùy chọn triển khai mới" (New deployment).
 * 4. Chọn loại: "Ứng dụng web" (Web app):
 *    - Thực thi dưới tên (Execute as): Tôi (Me)
 *    - Người có quyền truy cập (Who has access): Bất kỳ ai (Anyone)
 * 5. Bấm "Triển khai" (Deploy), cấp quyền gửi mail cho chính tài khoản của bạn.
 * 6. Copy "URL ứng dụng web" (dạng https://script.google.com/macros/s/.../exec)
 *    dán vào ô "Gmail / Webhook URL" trong Popup của extension FAP News Notifier -> Lưu -> Test!
 */

// Nếu deploy bằng Gmail phụ: điền địa chỉ Gmail chính muốn nhận tin vào đây.
// Để rỗng '' thì tự gửi về chính Gmail đang deploy script.
var RECIPIENT_EMAIL = '';

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var data = JSON.parse(raw);
    var items = Array.isArray(data.items) ? data.items : [];

    if (items.length === 0) {
      return jsonResponse({ ok: true, sent: 0, message: 'No items to send' });
    }

    // Gửi về RECIPIENT_EMAIL (nếu có điền), mặc định gửi về chính Gmail deploy script
    var recipient = RECIPIENT_EMAIL || Session.getEffectiveUser().getEmail();
    var nowStr = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy HH:mm');

    var subject =
      items.length === 1
        ? '[FAP] ' + items[0].title
        : '[FAP] ' + items.length + ' thông báo mới (' + nowStr + ')';

    var plainParts = [];
    var htmlParts = [];

    htmlParts.push(
      '<div style="font-family:Segoe UI,Arial,sans-serif;max-width:720px;margin:0 auto;color:#0f172a;line-height:1.55;">' +
        '<div style="background:#f37021;color:#fff;padding:14px 18px;border-radius:8px 8px 0 0;">' +
        '<h2 style="margin:0;font-size:17px;">📢 Thông báo mới từ hệ thống FAP</h2>' +
        '<div style="font-size:12px;opacity:0.9;margin-top:4px;">Tổng hợp lúc ' + escapeHtml(nowStr) + ' • ' + items.length + ' tin mới</div>' +
        '</div>' +
        '<div style="border:1px solid #e2e8f0;border-top:none;border-radius:0 0 8px 8px;padding:16px 18px;background:#ffffff;">'
    );

    items.forEach(function (item, idx) {
      var title = item.title || '(Không có tiêu đề)';
      var category = item.category || 'Thông tin chung';
      var timestamp = item.timestamp || (item.isPinned ? 'Ghim' : '');
      var url = item.url || 'https://fap.fpt.edu.vn/';
      var content = (item.content || '').trim();
      var attachments = Array.isArray(item.attachments) ? item.attachments : [];

      // Plain text (tối ưu để Gemini trong Gmail đọc và tóm tắt chính xác)
      plainParts.push(
        (idx + 1) + '. ' + title + '\n' +
        'Chuyên mục: ' + category + (timestamp ? ' | Thời gian: ' + timestamp : '') + '\n' +
        'Link: ' + url + '\n' +
        (content ? '\nNội dung:\n' + content + '\n' : '') +
        (attachments.length > 0
          ? '\nTệp đính kèm:\n' + attachments.map(function (a) { return '- ' + a.text + ': ' + a.url; }).join('\n') + '\n'
          : '')
      );

      // HTML card
      htmlParts.push(
        '<div style="padding:14px 0;' + (idx > 0 ? 'border-top:1px solid #e2e8f0;' : '') + '">' +
          '<div style="margin-bottom:6px;">' +
            '<span style="display:inline-block;background:#fff7ed;color:#c2410c;border:1px solid #fed7aa;font-size:11px;font-weight:600;padding:2px 8px;border-radius:4px;margin-right:6px;">' +
              escapeHtml(category) +
            '</span>' +
            (item.isPinned
              ? '<span style="display:inline-block;background:#fef3c7;color:#b45309;font-size:11px;font-weight:600;padding:2px 8px;border-radius:4px;margin-right:6px;">Ghim</span>'
              : '') +
            (timestamp
              ? '<span style="font-size:12px;color:#64748b;">' + escapeHtml(timestamp) + '</span>'
              : '') +
          '</div>' +
          '<h3 style="margin:4px 0 8px;font-size:15px;">' +
            '<a href="' + escapeHtml(url) + '" style="color:#0f172a;text-decoration:none;">' + escapeHtml(title) + '</a>' +
          '</h3>' +
          (content
            ? '<div style="font-size:13.5px;color:#334155;white-space:pre-line;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;margin-bottom:8px;">' +
                escapeHtml(content) +
              '</div>'
            : '') +
          (attachments.length > 0
            ? '<div style="font-size:12.5px;margin-bottom:8px;"><strong>Đính kèm:</strong> ' +
                attachments.map(function (a) {
                  return '<a href="' + escapeHtml(a.url) + '" style="color:#2563eb;">' + escapeHtml(a.text || 'Tải tệp') + '</a>';
                }).join(' • ') +
              '</div>'
            : '') +
          '<a href="' + escapeHtml(url) + '" style="font-size:12.5px;color:#f37021;font-weight:600;text-decoration:none;">Xem chi tiết trên FAP →</a>' +
        '</div>'
      );
    });

    htmlParts.push('</div></div>');

    MailApp.sendEmail({
      to: recipient,
      subject: subject,
      body: plainParts.join('\n----------------------------------------\n\n'),
      htmlBody: htmlParts.join(''),
      name: 'FAP News Notifier',
    });

    return jsonResponse({ ok: true, sent: items.length, to: recipient });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
