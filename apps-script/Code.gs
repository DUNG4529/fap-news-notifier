/**
 * FAP News Notifier -> Public/Personal Email Relay (Google Apps Script)
 * Nhận danh sách tin FAP từ extension và gửi tới địa chỉ email người nhận (recipientEmail).
 */

var FALLBACK_RECIPIENT_EMAIL = '';

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email.trim());
}

function sanitizeFapUrl(url) {
  var u = String(url || '').trim();
  if (/^https:\/\/fap\.fpt\.edu\.vn\//i.test(u)) return u;
  return 'https://fap.fpt.edu.vn/';
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var data = JSON.parse(raw);

    if (data.source !== 'fap') {
      return jsonResponse({ ok: false, error: 'Invalid source' });
    }

    var items = Array.isArray(data.items) ? data.items.slice(0, 20) : [];
    if (items.length === 0) {
      return jsonResponse({ ok: true, sent: 0, message: 'No items to send' });
    }

    var requestedEmail = typeof data.recipientEmail === 'string' ? data.recipientEmail.trim() : '';
    var recipient = isValidEmail(requestedEmail)
      ? requestedEmail
      : (FALLBACK_RECIPIENT_EMAIL || Session.getEffectiveUser().getEmail());

    if (!isValidEmail(recipient)) {
      return jsonResponse({ ok: false, error: 'Missing or invalid recipientEmail' });
    }

    var nowStr = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy HH:mm');
    var subject =
      items.length === 1
        ? '[FAP] ' + String(items[0].title || 'New announcement').slice(0, 180)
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
      var title = String(item.title || '(No title)').slice(0, 300);
      var category = String(item.category || 'Thông tin chung').slice(0, 80);
      var timestamp = String(item.timestamp || (item.isPinned ? 'Pinned' : '')).slice(0, 40);
      var url = sanitizeFapUrl(item.url);
      var content = String(item.content || '').trim().slice(0, 6000);
      var attachments = Array.isArray(item.attachments) ? item.attachments.slice(0, 10) : [];

      plainParts.push(
        (idx + 1) + '. ' + title + '\n' +
        'Chuyên mục: ' + category + (timestamp ? ' | Thời gian: ' + timestamp : '') + '\n' +
        'Link: ' + url + '\n' +
        (content ? '\nNội dung:\n' + content + '\n' : '') +
        (attachments.length > 0
          ? '\nTệp đính kèm:\n' + attachments.map(function (a) { return '- ' + a.text + ': ' + a.url; }).join('\n') + '\n'
          : '')
      );

      htmlParts.push(
        '<div style="padding:14px 0;' + (idx > 0 ? 'border-top:1px solid #e2e8f0;' : '') + '">' +
          '<div style="margin-bottom:6px;">' +
            '<span style="display:inline-block;background:#fff7ed;color:#c2410c;border:1px solid #fed7aa;font-size:11px;font-weight:600;padding:2px 8px;border-radius:4px;margin-right:6px;">' +
              escapeHtml(category) +
            '</span>' +
            (item.isPinned
              ? '<span style="display:inline-block;background:#fef3c7;color:#b45309;font-size:11px;font-weight:600;padding:2px 8px;border-radius:4px;margin-right:6px;">Pinned</span>'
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
            ? '<div style="font-size:12.5px;margin-bottom:8px;"><strong>Attachments:</strong> ' +
                attachments.map(function (a) {
                  return '<a href="' + escapeHtml(a.url) + '" style="color:#2563eb;">' + escapeHtml(a.text || 'Download') + '</a>';
                }).join(' • ') +
              '</div>'
            : '') +
          '<a href="' + escapeHtml(url) + '" style="font-size:12.5px;color:#f37021;font-weight:600;text-decoration:none;">View on FAP →</a>' +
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
