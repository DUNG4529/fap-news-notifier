/**
 * FAP News Notifier - Content Script
 * Theo dõi khối "Tin tức mới nhất / Latest news" trên trang chủ (https://fap.fpt.edu.vn/)
 * và danh sách tin trên trang https://fap.fpt.edu.vn/News.
 * Đọc trực tiếp DOM bằng MutationObserver (không dùng fetch() ép đăng nhập SSO).
 */

(() => {
  'use strict';

  // Tránh đăng ký trùng observer/listener nếu background tự động re-inject sau khi Reload extension
  if (window.__FAP_NEWS_NOTIFIER_LOADED__) return;
  window.__FAP_NEWS_NOTIFIER_LOADED__ = true;

  // =========================================================================
  // 1. CẤU HÌNH DOM SELECTORS (Đã khớp 100% với giao diện FAP mới)
  // =========================================================================
  const SELECTORS = {
    // [TÙY CHỌN] Điền selector riêng nếu muốn ghi đè toàn bộ logic mặc định
    customItemSelector: '',

    // Giao diện Trang chủ FAP mới (https://fap.fpt.edu.vn/)
    homeSection: 'div[data-home-slot="news"], .fap-home-news-card',
    homeItem: '.fap-home-news-list a.fap-home-news-item, a.fap-home-news-item',
    homeTitle: '.fap-home-news-item__title',
    homeMeta: '.fap-home-news-item__meta',
    homePinned: '.fap-home-news-item__meta--pinned, .fap-home-news-item__icon--pinned',
    homeCategoryIcon: 'i.ri-folder-2-line',
    homeDateIcon: 'i.ri-calendar-line',

    // Giao diện trang Danh sách Tin tức FAP mới (https://fap.fpt.edu.vn/News)
    newsTableRow: 'table.fap-sheet tbody tr',
    newsDetailLink: 'a[href*="/News/Detail/" i]',

    // Fallback: hỗ trợ cả tiếng Việt & tiếng Anh nếu FAP đổi class
    headingKeywords: ['tin tức mới nhất', 'tin tuc moi nhat', 'latest news', 'tin tức', 'tin tuc'],
    classicNewsLinks: 'a[href*="NewsDetail.aspx" i]',

    // Selector nhận diện trạng thái chưa đọc (nếu có chấm xanh)
    unreadCandidates: [
      '[class*="unread"]',
      '[data-unread="true"]',
      '.fap-home-news-item__dot',
      '.unread-dot',
    ],
  };

  // Danh sách chuyên mục FAP chuẩn để nhận diện & phân loại
  const CATEGORY_RULES = [
    {
      key: 'khao_thi',
      label: 'Thông tin Khảo Thí',
      patterns: ['thông tin khảo thí', 'khảo thí', 'khao thi'],
    },
    {
      key: 'dao_tao',
      label: 'Thông tin Đào tạo',
      patterns: ['thông tin đào tạo', 'đào tạo', 'dao tao'],
    },
    {
      key: 'tai_chinh',
      label: 'Thông báo tài chính',
      patterns: ['thông báo tài chính', 'tài chính', 'tai chinh', 'học phí', 'hoc phi'],
    },
    {
      key: 'dich_vu_sv',
      label: 'Thông tin Dịch vụ sinh viên',
      patterns: ['dịch vụ sinh viên', 'dich vu sinh vien', 'dvsv', 'ctsv', 'công tác sinh viên'],
    },
    {
      key: 'chung',
      label: 'Thông tin chung',
      patterns: ['thông tin chung', 'thong tin chung', 'thông báo chung'],
    },
  ];

  // Hỗ trợ cả DD/MM/YYYY HH:mm (FAP mới) và DD/MM/YY HH:mm (FAP cổ điển)
  const DATE_REGEX = /\b(\d{1,2}\/\d{1,2}\/\d{2,4}(?:\s+\d{1,2}:\d{2})?)\b/;
  const DEBOUNCE_MS = 800;

  let debounceTimer = null;
  let lastSentSignature = '';
  let lastUrl = location.href;

  // =========================================================================
  // 2. HÀM TIỆN ÍCH CHUẨN HÓA & HASH CHỐNG TRÙNG LẶP
  // =========================================================================

  function normalizeText(str) {
    return String(str || '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeForHash(str) {
    return normalizeText(str).toLowerCase();
  }

  /**
   * Hash FNV-1a 64-bit ổn định theo tổ hợp (title + category + timestamp).
   * Tuyệt đối không hash nguyên innerText để tránh báo trùng khi đổi trạng thái chưa đọc / Ghim.
   */
  function computeNewsId(title, category, timestamp) {
    const input = `${normalizeForHash(title)}|${normalizeForHash(category)}|${normalizeForHash(timestamp)}`;
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= ch;
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
    const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
    return `fn_${hex1}${hex2}`;
  }

  function resolveCategory(rawCategoryText, titleFallback = '') {
    const tryMatch = (txt) => {
      const lower = normalizeText(txt).toLowerCase();
      if (!lower) return null;
      for (const rule of CATEGORY_RULES) {
        if (rule.patterns.some((p) => lower.includes(p))) {
          return { key: rule.key, label: rule.label };
        }
      }
      return null;
    };

    const direct = tryMatch(rawCategoryText);
    if (direct) return direct;

    const fromTitle = tryMatch(titleFallback);
    if (fromTitle) return fromTitle;

    const cleanedRaw = normalizeText(rawCategoryText);
    if (cleanedRaw) {
      return { key: 'khac', label: cleanedRaw };
    }
    return { key: 'chung', label: 'Thông tin chung' };
  }

  function toAbsoluteUrl(href) {
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) {
      return location.href;
    }
    try {
      return new URL(href, location.href).href;
    } catch {
      return location.href;
    }
  }

  function detectUnread(itemEl) {
    for (const sel of SELECTORS.unreadCandidates) {
      if (itemEl.matches(sel) || itemEl.querySelector(sel)) {
        return true;
      }
    }

    // Heuristic chấm tròn màu xanh ở bên trái mục tin (nếu UI bật chấm unread)
    const itemRect = itemEl.getBoundingClientRect();
    const candidates = itemEl.querySelectorAll('span, div, i');
    for (const el of candidates) {
      if (el.childElementCount > 0 || normalizeText(el.textContent).length > 0) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 4 || rect.width > 14 || rect.height < 4 || rect.height > 14) continue;
      if (Math.abs(rect.width - rect.height) > 3) continue;
      if (itemRect.width > 0 && rect.left - itemRect.left > Math.min(48, itemRect.width * 0.25)) continue;

      const style = window.getComputedStyle(el);
      const match = (style.backgroundColor || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (match) {
        const [, r, g, b] = match.map(Number);
        if (b >= 140 && b > r + 40 && b >= g) return true;
      }
    }
    return false;
  }

  function normalizeTimestamp(ts) {
    const clean = normalizeText(ts);
    if (!clean) return '';
    // Chuẩn hóa năm 2 chữ số của FAP cũ (vd: 30/12/26 14:30 -> 30/12/2026 14:30)
    return clean.replace(/^(\d{1,2})\/(\d{1,2})\/(\d{2})(\s+\d{1,2}:\d{2})?$/, '$1/$2/20$3$4');
  }

  function buildNewsItem({ title, rawCategory, timestamp, isPinned, isUnread, url }) {
    const cleanTitle = normalizeText(title);
    if (!cleanTitle || cleanTitle.length < 3) return null;

    const cleanTimestamp = normalizeTimestamp(timestamp);
    const cat = resolveCategory(rawCategory, cleanTitle);
    const id = computeNewsId(cleanTitle, cat.label, cleanTimestamp);

    return {
      id,
      title: cleanTitle,
      category: cat.label,
      categoryKey: cat.key,
      timestamp: cleanTimestamp,
      isPinned: Boolean(isPinned),
      isUnread: Boolean(isUnread),
      url: toAbsoluteUrl(url),
      detectedAt: new Date().toISOString(),
    };
  }

  // =========================================================================
  // 3. PARSERS CHO TỪNG GIAO DIỆN FAP (Trang chủ / Trang /News / Classic)
  // =========================================================================

  /**
   * Parser 1: Khối "Tin tức mới nhất / Latest news" trên Trang chủ FAP mới
   * Cấu trúc thật: a.fap-home-news-item[href="/News/Detail/<uuid>"]
   */
  function parseHomeNewsItem(anchorEl) {
    const titleEl = anchorEl.querySelector(SELECTORS.homeTitle);
    const title = titleEl ? titleEl.textContent : anchorEl.textContent;

    const metaEl = anchorEl.querySelector(SELECTORS.homeMeta);
    const isPinned = Boolean(
      anchorEl.querySelector(SELECTORS.homePinned) ||
      (metaEl && /\b(ghim|pinned)\b/i.test(metaEl.textContent || ''))
    );

    // Chuyên mục: span chứa <i class="ri-folder-2-line">
    let rawCategory = '';
    const folderIcon = anchorEl.querySelector(SELECTORS.homeCategoryIcon);
    if (folderIcon && folderIcon.parentElement) {
      rawCategory = folderIcon.parentElement.textContent || '';
    }

    // Thời gian: span chứa <i class="ri-calendar-line"> (có thể rỗng với tin Ghim)
    let timestamp = '';
    const calIcon = anchorEl.querySelector(SELECTORS.homeDateIcon);
    if (calIcon && calIcon.parentElement) {
      const m = (calIcon.parentElement.textContent || '').match(DATE_REGEX);
      timestamp = m ? m[1] : normalizeText(calIcon.parentElement.textContent);
    } else if (metaEl) {
      const m = (metaEl.textContent || '').match(DATE_REGEX);
      timestamp = m ? m[1] : '';
    }

    return buildNewsItem({
      title,
      rawCategory,
      timestamp,
      isPinned,
      isUnread: detectUnread(anchorEl),
      url: anchorEl.getAttribute('href'),
    });
  }

  /**
   * Parser 2: Bảng danh sách tin trên trang https://fap.fpt.edu.vn/News
   * Cấu trúc thật: table.fap-sheet tbody tr
   */
  function parseNewsTableRow(rowEl) {
    const linkEl = rowEl.querySelector('td:nth-child(2) a[href*="/News/Detail/" i], a.fw-medium[href*="/News/Detail/" i], a[href*="/News/Detail/" i]');
    if (!linkEl) return null;

    const cells = Array.from(rowEl.querySelectorAll('td'));
    const title = linkEl.textContent || '';

    // Tìm cột Type / Loại (ưu tiên data-label, fallback cột thứ 3)
    const typeCell =
      cells.find((td) => /type|loại|chuyên mục/i.test(td.getAttribute('data-label') || '')) ||
      cells[2];
    const rawCategory = typeCell ? typeCell.textContent : '';

    // Tìm cột Pinned / Ghim (ưu tiên data-label, fallback cột thứ 5)
    const pinCell =
      cells.find((td) => /pinned|ghim/i.test(td.getAttribute('data-label') || '')) ||
      cells[4];
    const pinText = normalizeText(pinCell ? pinCell.textContent : '');
    const isPinned = Boolean(
      pinText === '✓' ||
      /^(yes|có|ghim|pinned|true)$/i.test(pinText) ||
      (pinCell && pinCell.querySelector('i[class*="pin"], i[class*="check"]'))
    );

    // Tìm cột Created at / Ngày tạo (ưu tiên data-label, fallback cột thứ 6)
    const createdCell =
      cells.find((td) => /created|ngày tạo|thời gian/i.test(td.getAttribute('data-label') || '')) ||
      cells[5];
    const createdMatch = (createdCell ? createdCell.textContent : '').match(DATE_REGEX);
    const timestamp = createdMatch ? createdMatch[1] : '';

    return buildNewsItem({
      title,
      rawCategory,
      timestamp,
      isPinned,
      isUnread: detectUnread(rowEl),
      url: linkEl.getAttribute('href'),
    });
  }

  /**
   * Parser 3: Giao diện FAP cổ điển (Student.aspx, CmsFAP/News.aspx -> NewsDetail.aspx?id=...)
   * Định dạng phổ biến: "30/12/26 14:30 - [Khảo thí] Công bố kết quả..."
   */
  function parseClassicNewsLink(linkEl) {
    const rowEl = linkEl.closest('li, tr') || linkEl;
    const rawLinkText = normalizeText(linkEl.textContent || '');
    const rawRowText = normalizeText(rowEl.innerText || rowEl.textContent || '');
    const sourceText = rawLinkText.length >= 6 ? rawLinkText : rawRowText;
    if (sourceText.length < 6) return null;

    const dateMatch = rawRowText.match(DATE_REGEX) || rawLinkText.match(DATE_REGEX);
    const timestamp = dateMatch ? dateMatch[1] : '';
    const isPinned = /\b(ghim|pinned|important)\b/i.test(rawRowText);

    // Tách bỏ mốc thời gian & dấu "-" ở đầu tiêu đề của FAP cũ
    const title = sourceText
      .replace(DATE_REGEX, '')
      .replace(/^\s*[-–:|•]+\s*/, '')
      .replace(/\s*[-–:|•]+\s*$/, '')
      .trim();

    return buildNewsItem({
      title,
      rawCategory: title,
      timestamp,
      isPinned,
      isUnread: detectUnread(rowEl),
      url: linkEl.getAttribute('href'),
    });
  }

  /**
   * Parser 4: Fallback cho custom selector hoặc cấu trúc tổng quát
   */
  function parseGenericElement(el) {
    const rawText = normalizeText(el.innerText || el.textContent || '');
    if (rawText.length < 8) return null;

    const linkEl = el.matches('a[href]') ? el : el.querySelector('a[href]');
    const dateMatch = rawText.match(DATE_REGEX);
    const timestamp = dateMatch ? dateMatch[1] : '';
    const isPinned = /\b(ghim|pinned)\b/i.test(rawText);
    const title = (linkEl ? linkEl.textContent : rawText)
      .replace(DATE_REGEX, '')
      .replace(/^\s*[-–:|•]+\s*/, '')
      .trim();

    return buildNewsItem({
      title,
      rawCategory: rawText,
      timestamp,
      isPinned,
      isUnread: detectUnread(el),
      url: linkEl ? linkEl.getAttribute('href') : location.href,
    });
  }

  // =========================================================================
  // 4. HÀM CHÍNH TRÍCH XUẤT DANH SÁCH TIN (extractNewsItems)
  // =========================================================================

  function extractNewsItems() {
    const results = [];
    const seenInPage = new Set();

    const pushUnique = (item) => {
      if (item && !seenInPage.has(item.id)) {
        seenInPage.add(item.id);
        results.push(item);
      }
    };

    // Chiến lược A: Custom selector nếu người dùng cấu hình tay
    if (SELECTORS.customItemSelector) {
      document.querySelectorAll(SELECTORS.customItemSelector).forEach((el) => {
        pushUnique(parseGenericElement(el));
      });
      if (results.length > 0) return results;
    }

    // Chiến lược B: Trang chủ FAP mới (.fap-home-news-item)
    const homeItems = document.querySelectorAll(SELECTORS.homeItem);
    if (homeItems.length > 0) {
      homeItems.forEach((el) => pushUnique(parseHomeNewsItem(el)));
      if (results.length > 0) return results;
    }

    // Chiến lược C: Trang danh sách /News FAP mới (table.fap-sheet tbody tr)
    const tableRows = document.querySelectorAll(SELECTORS.newsTableRow);
    if (tableRows.length > 0) {
      tableRows.forEach((row) => pushUnique(parseNewsTableRow(row)));
      if (results.length > 0) return results;
    }

    // Chiến lược D: Giao diện FAP cổ điển (Student.aspx / CmsFAP/News.aspx -> NewsDetail.aspx)
    const classicLinks = document.querySelectorAll(SELECTORS.classicNewsLinks);
    if (classicLinks.length > 0) {
      classicLinks.forEach((link) => pushUnique(parseClassicNewsLink(link)));
      if (results.length > 0) return results;
    }

    // Chiến lược E: Fallback mọi link /News/Detail/ còn lại
    const fallbackLinks = document.querySelectorAll(SELECTORS.newsDetailLink);
    fallbackLinks.forEach((link) => {
      const row = link.closest('tr, li, article') || link;
      pushUnique(parseGenericElement(row));
    });

    return results;
  }

  // =========================================================================
  // 4.2 TỰ ĐỘNG NHẬN DIỆN EMAIL SINH VIÊN TỪ THẺ "Email" TRÊN TRANG CHỦ FAP
  // =========================================================================

  const EMAIL_REGEX = /\b([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/;
  const IGNORED_EMAIL_PREFIXES = /^(fap-noreply|feid-noreply|noreply|no-reply|dichvusinhvien|ctsv|qldt|khaothi|support|admin)@/i;

  function extractStudentEmail() {
    // 1. Ưu tiên tìm thẻ/label đúng chữ "Email" (xuất hiện trên cả 2 giao diện FAP)
    const nodes = document.querySelectorAll('span, div, p, dt, th, label, small, h5, h6');
    for (const node of nodes) {
      if (node.childElementCount > 1) continue;
      const label = normalizeText(node.textContent).toLowerCase();
      if (label !== 'email' && label !== 'email:') continue;

      // Tìm email trong phần tử cha gần nhất (tối đa 3 cấp)
      let box = node.parentElement;
      for (let depth = 0; depth < 3 && box && box !== document.body; depth++) {
        const text = normalizeText(box.innerText || box.textContent || '');
        if (text.length <= 200) {
          const m = text.match(EMAIL_REGEX);
          if (m && !IGNORED_EMAIL_PREFIXES.test(m[1])) {
            return m[1].toLowerCase();
          }
        }
        box = box.parentElement;
      }
    }

    // 2. Fallback: tìm email trong khối "THÔNG TIN SINH VIÊN" / header
    const profileBox = document.querySelector('[class*="student"], [class*="profile"], header');
    if (profileBox) {
      const m = (profileBox.innerText || '').match(EMAIL_REGEX);
      if (m && !IGNORED_EMAIL_PREFIXES.test(m[1])) {
        return m[1].toLowerCase();
      }
    }

    return '';
  }

  // =========================================================================
  // 4.5 LẤY NỘI DUNG CHI TIẾT BÀI VIẾT + ĐÍNH KÈM + ẢNH (Để gửi kèm trong Email)
  // =========================================================================

  const SKIP_IMG_REGEX = /logo|avatar|icon|emoji|favicon|pixel|tracking|spinner|loading/i;

  function compressBlobToDataUrl(blob, maxWidth = 960, quality = 0.78) {
    return new Promise((resolve) => {
      try {
        const objUrl = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(objUrl);
          // Bỏ qua ảnh quá nhỏ (icon trang trí)
          if (img.naturalWidth < 48 && img.naturalHeight < 48) {
            resolve(null);
            return;
          }
          const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
          const w = Math.max(1, Math.round(img.naturalWidth * scale));
          const h = Math.max(1, Math.round(img.naturalHeight * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', quality);
          resolve(dataUrl);
        };
        img.onerror = () => {
          URL.revokeObjectURL(objUrl);
          resolve(null);
        };
        img.src = objUrl;
      } catch {
        resolve(null);
      }
    });
  }

  async function extractArticleImages(clone, maxImages = 4) {
    const images = [];
    const seen = new Set();
    const imgNodes = Array.from(clone.querySelectorAll('img[src]'));

    for (const imgEl of imgNodes) {
      if (images.length >= maxImages) break;
      const rawSrc = (imgEl.getAttribute('src') || '').trim();
      if (!rawSrc || rawSrc.startsWith('blob:')) continue;
      const alt = normalizeText(imgEl.getAttribute('alt') || '');
      const cls = String(imgEl.className || '');
      if (SKIP_IMG_REGEX.test(cls) || (!rawSrc.startsWith('data:') && SKIP_IMG_REGEX.test(rawSrc))) {
        continue;
      }

      let added = false;

      // 1. Ảnh đã ở dạng data:image/... base64 sẵn trong HTML
      if (rawSrc.startsWith('data:image/')) {
        const key = rawSrc.slice(0, 120);
        if (seen.has(key)) continue;
        seen.add(key);
        try {
          const blob = await (await fetch(rawSrc)).blob();
          const compressed = await compressBlobToDataUrl(blob);
          if (compressed) {
            const b64 = compressed.split(',')[1] || '';
            if (b64 && b64.length < 350000) {
              images.push({ alt: alt || 'Announcement image', mimeType: 'image/jpeg', base64: b64, url: '' });
              added = true;
            }
          }
        } catch {
          // ignore
        }
      } else {
        const absUrl = toAbsoluteUrl(rawSrc);
        if (seen.has(absUrl)) continue;
        seen.add(absUrl);

        const isFapHosted = /^https:\/\/fap\.fpt\.edu\.vn\//i.test(absUrl);
        if (isFapHosted) {
          // Ảnh lưu trên FAP nằm sau Cloudflare/SSO -> tải bằng phiên đang đăng nhập & nén gửi inline (cid:)
          try {
            const res = await fetch(absUrl, { credentials: 'include' });
            if (res.ok) {
              const blob = await res.blob();
              if (blob.type.startsWith('image/')) {
                const compressed = await compressBlobToDataUrl(blob);
                if (compressed) {
                  const b64 = compressed.split(',')[1] || '';
                  if (b64 && b64.length < 350000) {
                    images.push({ alt: alt || 'Announcement image', mimeType: 'image/jpeg', base64: b64, url: absUrl });
                    added = true;
                  }
                }
              }
            }
          } catch {
            images.push({ alt: alt || 'Announcement image', url: absUrl });
            added = true;
          }
        } else {
          // Ảnh host bên ngoài (công khai) -> nhúng thẳng URL
          images.push({ alt: alt || 'Announcement image', url: absUrl });
          added = true;
        }
      }

      // Chèn token [[IMAGE_i]] ngay tại đúng vị trí ảnh gốc trong bài để giữ nguyên bố cục tin
      if (added) {
        const imgIndex = images.length - 1;
        const marker = document.createTextNode(`\n[[IMAGE_${imgIndex}]]\n`);
        imgEl.replaceWith(marker);
      }
    }

    return images;
  }

  async function fetchNewsDetailContent(url) {
    if (!url || !/\/News\/Detail\/|NewsDetail\.aspx/i.test(url)) {
      return { content: '', attachments: [], images: [] };
    }
    try {
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) return { content: '', attachments: [], images: [] };
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');

      // Ưu tiên khối nội dung chính trong cả FAP cũ (#ctl00_mainContent_divContent) và FAP mới
      const mainContainer =
        doc.querySelector(
          '#ctl00_mainContent_divContent, .fap-news-detail, .news-detail, article, main .card-body, .card-body, main'
        ) || doc.body;

      if (!mainContainer) return { content: '', attachments: [], images: [] };

      const clone = mainContainer.cloneNode(true);
      clone.querySelectorAll('script, style, nav, header, footer, aside, button, .breadcrumb').forEach((n) => n.remove());

      // Bỏ link "Về danh sách / Back to list" thừa ở cuối bài
      clone.querySelectorAll('a').forEach((a) => {
        const t = normalizeText(a.textContent).toLowerCase();
        if (t === 'về danh sách' || t === 'back to list' || t === 'quay lại') {
          a.remove();
        }
      });

      // Trích xuất ảnh trong bài viết (kể cả ảnh lưu sau SSO/Cloudflare của FAP)
      const images = await extractArticleImages(clone, 4);

      // Phân loại & gom toàn bộ tệp đính kèm, thư mục (Drive/OneDrive/SharePoint), Form, link tải FAP
      const attachments = [];
      const seenUrls = new Set();

      const classifyAttachment = (absUrl, rawText) => {
        const lowerUrl = absUrl.toLowerCase();
        const isRawUrlText = /^https?:\/\//i.test(rawText) || !rawText || rawText.length > 90;
        if (/drive\.google\.com\/drive\/folders|onedrive\.live\.com|1drv\.ms|sharepoint\.com|\/folders?\//i.test(lowerUrl)) {
          return { kind: 'folder', text: isRawUrlText ? 'Shared Folder' : rawText };
        }
        if (/docs\.google\.com\/forms|forms\.gle/i.test(lowerUrl)) {
          return { kind: 'form', text: isRawUrlText ? 'Google Form' : rawText };
        }
        if (/docs\.google\.com\/spreadsheets/i.test(lowerUrl)) {
          return { kind: 'sheet', text: isRawUrlText ? 'Google Sheet' : rawText };
        }
        if (/docs\.google\.com\/document/i.test(lowerUrl)) {
          return { kind: 'doc', text: isRawUrlText ? 'Google Doc' : rawText };
        }
        if (/\.pdf(\?|$)/i.test(lowerUrl)) {
          return { kind: 'pdf', text: isRawUrlText ? 'PDF Document' : rawText };
        }
        if (/\.(zip|rar|7z)(\?|$)/i.test(lowerUrl)) {
          return { kind: 'archive', text: isRawUrlText ? 'Archive File' : rawText };
        }
        return { kind: 'file', text: isRawUrlText ? 'Attachment' : rawText };
      };

      clone.querySelectorAll('a[href]').forEach((a) => {
        const href = a.getAttribute('href') || '';
        if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
        const absUrl = toAbsoluteUrl(href);
        if (seenUrls.has(absUrl)) return;
        const inAttachBlock = Boolean(a.closest('[class*="attach" i], [class*="file" i], [class*="download" i]'));
        const matchesUrl =
          /\.(pdf|docx?|xlsx?|pptx?|zip|rar|7z|png|jpe?g)(\?|$)/i.test(absUrl) ||
          /download|attachment|\/files?\/|storage|blob\.core\.windows\.net|drive\.google\.com|docs\.google\.com|forms\.gle|1drv\.ms|onedrive\.live\.com|sharepoint\.com/i.test(absUrl);

        if (inAttachBlock || matchesUrl) {
          seenUrls.add(absUrl);
          const rawLabel = normalizeText(a.textContent);
          const meta = classifyAttachment(absUrl, rawLabel);
          attachments.push({
            kind: meta.kind,
            text: meta.text,
            url: absUrl,
          });
        }
      });

      // Giữ xuống dòng sạch theo thẻ block (<p>, <br>, <li>, <div>) vì DOMParser không render layout cho innerText
      clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
      clone.querySelectorAll('p, li, h1, h2, h3, h4, tr').forEach((el) => {
        el.append('\n');
      });

      const text = (clone.textContent || '')
        .replace(/\r/g, '')
        .split('\n')
        .map((line) => line.replace(/[ \t]+/g, ' ').trim())
        .filter((line) => line.length > 0)
        .join('\n')
        .slice(0, 6000);

      return { content: text, attachments, images };
    } catch {
      return { content: '', attachments: [], images: [] };
    }
  }

  // =========================================================================
  // 5. GỬI DỮ LIỆU VỀ BACKGROUND & QUAN SÁT DOM (MutationObserver + Debounce)
  // =========================================================================

  function scanAndReport(force = false) {
    try {
      const items = extractNewsItems();
      const detectedEmail = extractStudentEmail();
      if (items.length === 0 && !detectedEmail) {
        return { ok: true, count: 0, items: [] };
      }

      const signature = `${detectedEmail}|` + items.map((i) => `${i.id}:${i.isUnread ? 1 : 0}:${i.isPinned ? 1 : 0}`).join(',');
      if (!force && signature === lastSentSignature) {
        return { ok: true, count: items.length, items, skipped: true };
      }
      lastSentSignature = signature;

      chrome.runtime.sendMessage(
        {
          type: 'NEWS_SCANNED',
          payload: {
            items,
            detectedEmail,
            pageUrl: location.href,
            scannedAt: new Date().toISOString(),
          },
        },
        () => {
          if (chrome.runtime.lastError) {
            console.debug('[FAP News Notifier] sendMessage notice:', chrome.runtime.lastError.message);
          }
        }
      );

      return { ok: true, count: items.length, items, detectedEmail };
    } catch (err) {
      console.warn('[FAP News Notifier] Lỗi khi quét DOM:', err);
      return { ok: false, count: 0, error: String(err) };
    }
  }

  function scheduleScan() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      scanAndReport(false);
    }, DEBOUNCE_MS);
  }

  const observer = new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      lastSentSignature = '';
    }
    scheduleScan();
  });

  if (document.body) {
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  window.addEventListener('popstate', () => {
    lastSentSignature = '';
    scheduleScan();
  });
  window.addEventListener('hashchange', () => {
    lastSentSignature = '';
    scheduleScan();
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === 'SCAN_NOW') {
      const res = scanAndReport(true);
      sendResponse(res);
      return true;
    }

    if (message?.type === 'GET_STUDENT_EMAIL') {
      sendResponse({ ok: true, email: extractStudentEmail() });
      return true;
    }

    if (message?.type === 'FETCH_NEWS_DETAILS') {
      const urls = Array.isArray(message.urls) ? message.urls.slice(0, 20) : [];
      // Tải theo đợt 3 bài/lần để tránh Cloudflare rate-limit khi Send All 10 bài
      (async () => {
        const details = [];
        const batchSize = 3;
        for (let i = 0; i < urls.length; i += batchSize) {
          const chunk = urls.slice(i, i + batchSize);
          const chunkRes = await Promise.all(chunk.map((u) => fetchNewsDetailContent(u)));
          details.push(...chunkRes);
        }
        sendResponse({ ok: true, details });
      })().catch(() => sendResponse({ ok: false, details: [] }));
      return true;
    }

    return false;
  });

  // Hàm hỗ trợ debug nhanh trong DevTools Console: gõ __fapNewsDebug()
  window.__fapNewsDebug = () => {
    const items = extractNewsItems();
    console.group('[FAP News Notifier] Debug');
    console.log('URL:', location.href, '| Found:', items.length);
    console.table(
      items.map(({ id, title, category, timestamp, isPinned, isUnread, url }) => ({
        id,
        title: title.slice(0, 60),
        category,
        timestamp,
        isPinned,
        isUnread,
        url,
      }))
    );
    console.groupEnd();
    return items;
  };

  scheduleScan();
})();
