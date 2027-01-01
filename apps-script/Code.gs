/**
 * FAP News Notifier -> Public/Personal Email Relay (Google Apps Script)
 * Receives FAP announcements from the Chrome extension and delivers a clean English digest email
 * with full article bodies, embedded inline images (cid:), and structured attachments / shared folders.
 */

var FALLBACK_RECIPIENT_EMAIL = '';

var CATEGORY_EN_MAP = {
  dao_tao: 'Academic',
  khao_thi: 'Exam',
  tai_chinh: 'Finance',
  dich_vu_sv: 'Student Services',
  chung: 'General',
  khac: 'Other',
};

function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email.trim());
}

function sanitizeFapUrl(url) {
  var u = String(url || '').trim();
  if (/^https:\/\/fap\.fpt\.edu\.vn\//i.test(u)) return u;
  return 'https://fap.fpt.edu.vn/';
}

function sanitizeExternalUrl(url) {
  var u = String(url || '').trim();
  if (/^https?:\/\//i.test(u)) return u;
  return '';
}

function getAttachmentMeta(att) {
  var kind = String((att && att.kind) || '').toLowerCase();
  var url = sanitizeExternalUrl(att && att.url);
  if (!kind && url) {
    if (/drive\.google\.com\/drive\/folders|onedrive\.live\.com|1drv\.ms|sharepoint\.com|\/folders?\//i.test(url)) {
      kind = 'folder';
    } else if (/docs\.google\.com\/forms|forms\.gle/i.test(url)) {
      kind = 'form';
    } else if (/docs\.google\.com\/spreadsheets/i.test(url)) {
      kind = 'sheet';
    } else if (/docs\.google\.com\/document/i.test(url)) {
      kind = 'doc';
    } else if (/\.pdf(\?|$)/i.test(url)) {
      kind = 'pdf';
    } else if (/\.(zip|rar|7z)(\?|$)/i.test(url)) {
      kind = 'archive';
    } else {
      kind = 'file';
    }
  }

  var iconMap = {
    folder: '📁',
    form: '📝',
    sheet: '📊',
    doc: '📄',
    pdf: '📕',
    archive: '🗜️',
    file: '📎',
  };
  var tagMap = {
    folder: 'Folder',
    form: 'Form',
    sheet: 'Sheet',
    doc: 'Document',
    pdf: 'PDF',
    archive: 'Archive',
    file: 'File',
  };

  var rawText = String((att && att.text) || '').trim();
  var isRawUrl = /^https?:\/\//i.test(rawText) || !rawText || rawText.length > 90;
  var label = isRawUrl ? (tagMap[kind] || 'Attachment') : rawText;

  return {
    icon: iconMap[kind] || '📎',
    tag: tagMap[kind] || 'File',
    label: label,
    url: url,
  };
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
        : '[FAP] ' + items.length + ' new announcements (' + nowStr + ')';

    var plainParts = [];
    var htmlParts = [];
    var inlineImages = {};
    var inlineImageCount = 0;
    var MAX_INLINE_IMAGES_PER_EMAIL = 12;

    htmlParts.push(
      '<div style="font-family:Segoe UI,Arial,sans-serif;max-width:720px;margin:0 auto;color:#0f172a;line-height:1.55;">' +
        '<div style="background:#f37021;color:#fff;padding:14px 18px;border-radius:8px 8px 0 0;">' +
        '<h2 style="margin:0;font-size:17px;">📢 New FAP Announcements</h2>' +
        '<div style="font-size:12px;opacity:0.92;margin-top:4px;">Digest generated at ' +
        escapeHtml(nowStr) +
        ' • ' +
        items.length +
        ' ' +
        (items.length === 1 ? 'item' : 'items') +
        '</div>' +
        '</div>' +
        '<div style="border:1px solid #e2e8f0;border-top:none;border-radius:0 0 8px 8px;padding:16px 18px;background:#ffffff;">'
    );

    items.forEach(function (item, idx) {
      var title = String(item.title || '(Untitled)').slice(0, 300);
      var catKey = String(item.categoryKey || '');
      var category = CATEGORY_EN_MAP[catKey] || String(item.category || 'General').slice(0, 80);
      var timestamp = String(item.timestamp || (item.isPinned ? 'Pinned' : '')).slice(0, 40);
      var url = sanitizeFapUrl(item.url);
      var content = String(item.content || '').trim().slice(0, 6000);
      var rawAttachments = Array.isArray(item.attachments) ? item.attachments.slice(0, 12) : [];
      var attachments = rawAttachments
        .map(getAttachmentMeta)
        .filter(function (a) { return Boolean(a.url); });

      // Embedded images (inline cid: blobs or external public URLs), preserving original in-article position via [[IMAGE_i]]
      var rawImages = Array.isArray(item.images) ? item.images.slice(0, 4) : [];
      var renderedImgMap = {};
      var imgAltMap = {};
      var usedImgIndices = {};
      var leftoverImgs = [];
      var imagePlainLines = [];

      if (rawImages.length > 0) {
        rawImages.forEach(function (img, imgIdx) {
          var alt = String((img && img.alt) || 'Announcement image').slice(0, 120);
          var extUrl = sanitizeExternalUrl(img && img.url);
          imgAltMap[imgIdx] = alt;

          if (img && img.base64 && inlineImageCount < MAX_INLINE_IMAGES_PER_EMAIL) {
            try {
              var mime = /^image\/(jpeg|jpg|png|gif|webp)$/i.test(String(img.mimeType || ''))
                ? String(img.mimeType)
                : 'image/jpeg';
              var cid = 'fap_img_' + idx + '_' + imgIdx;
              var bytes = Utilities.base64Decode(String(img.base64));
              inlineImages[cid] = Utilities.newBlob(bytes, mime, cid + '.jpg');
              inlineImageCount++;
              renderedImgMap[imgIdx] =
                '<div style="margin:10px 0;">' +
                  '<img src="cid:' + cid + '" alt="' + escapeHtml(alt) + '" style="max-width:100%;height:auto;border-radius:6px;border:1px solid #e2e8f0;display:block;" />' +
                '</div>';
              imagePlainLines.push('- [Embedded Image] ' + alt + (extUrl ? ' (' + extUrl + ')' : ''));
              return;
            } catch (imgErr) {
              // Fall back to URL if blob decode fails
            }
          }

          if (extUrl) {
            renderedImgMap[imgIdx] =
              '<div style="margin:10px 0;">' +
                '<a href="' + escapeHtml(extUrl) + '" style="display:block;text-decoration:none;">' +
                  '<img src="' + escapeHtml(extUrl) + '" alt="' + escapeHtml(alt) + '" style="max-width:100%;height:auto;border-radius:6px;border:1px solid #e2e8f0;display:block;" />' +
                '</a>' +
              '</div>';
            imagePlainLines.push('- [Image] ' + alt + ': ' + extUrl);
          }
        });
      }

      // Render HTML body with [[IMAGE_i]] replaced right in its original position
      var bodyHtml = '';
      if (content) {
        var escapedBody = escapeHtml(content).replace(/\[\[IMAGE_(\d+)\]\]/g, function (_m, numStr) {
          var n = Number(numStr);
          if (renderedImgMap[n]) {
            usedImgIndices[n] = true;
            return '</div>' + renderedImgMap[n] + '<div style="white-space:pre-line;">';
          }
          return '';
        });
        bodyHtml =
          '<div style="font-size:13.5px;color:#334155;background:#f8fafc;border:1px solid #e2e8f0;border-radius:6px;padding:10px 12px;margin-bottom:8px;">' +
            '<div style="white-space:pre-line;">' + escapedBody + '</div>' +
          '</div>';
      }

      // Any remaining images not referenced by a placeholder render cleanly below the body
      Object.keys(renderedImgMap).forEach(function (k) {
        if (!usedImgIndices[k]) leftoverImgs.push(renderedImgMap[k]);
      });
      var imagesHtml = leftoverImgs.length > 0 ? '<div style="margin:8px 0 10px;">' + leftoverImgs.join('') + '</div>' : '';

      var plainContent = content.replace(/\[\[IMAGE_(\d+)\]\]/g, function (_m, numStr) {
        var n = Number(numStr);
        return '[Image: ' + (imgAltMap[n] || 'Announcement image') + ']';
      });

      // Plain text (cleanly structured for Gemini summarization in Gmail)
      plainParts.push(
        (idx + 1) + '. ' + title + '\n' +
        'Category: ' + category + (timestamp ? ' | Date: ' + timestamp : '') + '\n' +
        'Link: ' + url + '\n' +
        (plainContent ? '\nContent:\n' + plainContent + '\n' : '') +
        (imagePlainLines.length > 0 ? '\nImages:\n' + imagePlainLines.join('\n') + '\n' : '') +
        (attachments.length > 0
          ? '\nAttachments & Folders:\n' +
            attachments.map(function (a) {
              return '- [' + a.tag + '] ' + a.label + ': ' + a.url;
            }).join('\n') +
            '\n'
          : '')
      );

      // Attachments & Folders card
      var attachHtml = '';
      if (attachments.length > 0) {
        attachHtml =
          '<div style="margin:8px 0 10px;padding:10px 12px;background:#f0f9ff;border:1px solid #bae6fd;border-radius:6px;">' +
            '<div style="font-size:11.5px;font-weight:700;color:#0369a1;text-transform:uppercase;letter-spacing:0.03em;margin-bottom:6px;">' +
              'Attachments &amp; Folders (' + attachments.length + ')' +
            '</div>' +
            '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">' +
            attachments.map(function (a) {
              return (
                '<tr><td style="padding:3px 0;font-size:12.5px;">' +
                  '<span style="margin-right:6px;">' + a.icon + '</span>' +
                  '<span style="display:inline-block;background:#e0f2fe;color:#075985;font-size:10.5px;font-weight:600;padding:1px 6px;border-radius:4px;margin-right:6px;">' +
                    escapeHtml(a.tag) +
                  '</span>' +
                  '<a href="' + escapeHtml(a.url) + '" style="color:#1d4ed8;font-weight:500;text-decoration:none;">' +
                    escapeHtml(a.label) + ' ↗' +
                  '</a>' +
                '</td></tr>'
              );
            }).join('') +
            '</table>' +
          '</div>';
      }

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
          bodyHtml +
          imagesHtml +
          attachHtml +
          '<a href="' + escapeHtml(url) + '" style="font-size:12.5px;color:#f37021;font-weight:600;text-decoration:none;">View on FAP →</a>' +
        '</div>'
      );
    });

    htmlParts.push('</div></div>');

    var mailOptions = {
      to: recipient,
      subject: subject,
      body: plainParts.join('\n----------------------------------------\n\n'),
      htmlBody: htmlParts.join(''),
      name: 'FAP News Notifier',
    };
    if (inlineImageCount > 0) {
      mailOptions.inlineImages = inlineImages;
    }

    MailApp.sendEmail(mailOptions);

    return jsonResponse({ ok: true, sent: items.length, images: inlineImageCount, to: recipient });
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
