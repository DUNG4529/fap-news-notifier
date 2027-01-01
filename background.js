/**
 * FAP News Notifier - Background Service Worker (Manifest V3)
 * Xử lý chống trùng lặp, First-run seeding, lọc chuyên mục, Chrome Notification & Webhook.
 */

const FAP_HOME_URL = 'https://fap.fpt.edu.vn/';
const MAX_CACHE_ITEMS = 150;
const MAX_SENT_EMAIL_IDS = 300;

const DEFAULT_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycbwD7r3_8F4MvZPhiEt_eM5YGyG7RmGGA8WBBjsG9i-Jh26Idd1EG70vIMhfzCnkQTnb/exec';

const DEFAULT_SETTINGS = {
  enabled: true,
  recipientEmail: '',
  categories: {
    dao_tao: true,
    khao_thi: true,
    tai_chinh: true,
    chung: true,
    dich_vu_sv: true,
    khac: true,
  },
  webhookUrl: DEFAULT_WEBHOOK_URL,
};

const DEFAULT_META = {
  lastScanAt: null,
  lastScanCount: 0,
  lastPageUrl: null,
  lastWebhookStatus: null,
};

// Hàng đợi tuần tự tránh race condition khi nhiều tab FAP gửi tin cùng lúc
let processQueue = Promise.resolve();

// =========================================================================
// 1. STORAGE HELPERS
// =========================================================================

async function getState() {
  const data = await chrome.storage.local.get([
    'settings',
    'hasSeeded',
    'seenIds',
    'sentEmailIds',
    'newsCache',
    'meta',
  ]);

  const settings = {
    ...DEFAULT_SETTINGS,
    ...(data.settings || {}),
    categories: {
      ...DEFAULT_SETTINGS.categories,
      ...((data.settings && data.settings.categories) || {}),
    },
  };

  const sentEmailIds = Array.isArray(data.sentEmailIds) ? data.sentEmailIds : [];
  const sentSet = new Set(sentEmailIds);
  const rawCache = Array.isArray(data.newsCache) ? data.newsCache : [];
  const syncedCache = sortNewsNewestFirst(
    rawCache.map((item) => ({
      ...item,
      sentToEmail: Boolean(item.sentToEmail || sentSet.has(item.id)),
    }))
  );

  return {
    settings,
    hasSeeded: Boolean(data.hasSeeded),
    seenIds: Array.isArray(data.seenIds) ? data.seenIds : [],
    sentEmailIds,
    newsCache: syncedCache,
    meta: { ...DEFAULT_META, ...(data.meta || {}) },
  };
}

function mergeUniqueIds(newIds, existingIds, maxLen) {
  const result = [];
  const seen = new Set();
  for (const id of [...newIds, ...existingIds]) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
    if (result.length >= maxLen) break;
  }
  return result;
}

function parseTimestampMs(ts) {
  if (!ts) return 0;
  const m = String(ts).match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (!m) return 0;
  let [, d, mo, y, h = '0', mi = '0'] = m;
  let year = Number(y);
  if (year < 100) year += 2000;
  return new Date(year, Number(mo) - 1, Number(d), Number(h), Number(mi)).getTime() || 0;
}

function sortNewsNewestFirst(items) {
  return [...items].sort((a, b) => {
    const ta = parseTimestampMs(a.timestamp);
    const tb = parseTimestampMs(b.timestamp);
    if (tb !== ta) return tb - ta;
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return String(b.detectedAt || '').localeCompare(String(a.detectedAt || ''));
  });
}

async function saveNotificationTarget(notificationId, url) {
  try {
    const store = chrome.storage.session || chrome.storage.local;
    const { notifTargets = {} } = await store.get('notifTargets');
    notifTargets[notificationId] = url || FAP_HOME_URL;

    // Giữ tối đa 50 ánh xạ gần nhất
    const keys = Object.keys(notifTargets);
    if (keys.length > 50) {
      for (const oldKey of keys.slice(0, keys.length - 50)) {
        delete notifTargets[oldKey];
      }
    }
    await store.set({ notifTargets });
  } catch (err) {
    console.warn('[FAP News Notifier] Không thể lưu notifTargets:', err);
  }
}

async function popNotificationTarget(notificationId) {
  try {
    const store = chrome.storage.session || chrome.storage.local;
    const { notifTargets = {} } = await store.get('notifTargets');
    const url = notifTargets[notificationId] || FAP_HOME_URL;
    delete notifTargets[notificationId];
    await store.set({ notifTargets });
    return url;
  } catch {
    return FAP_HOME_URL;
  }
}

// =========================================================================
// 2. CHROME NOTIFICATIONS
// =========================================================================

async function showNewsNotifications(items) {
  if (!items || items.length === 0) return;

  // Nếu có 1-3 tin mới: hiển thị từng thông báo riêng; nếu nhiều hơn: gộp 1 thông báo tổng hợp
  if (items.length <= 3) {
    for (const item of items) {
      const notifId = `fap_${item.id}_${Date.now()}`;
      const timeSuffix = item.timestamp ? ` • ${item.timestamp}` : item.isPinned ? ' • Pinned' : '';
      await saveNotificationTarget(notifId, item.url || FAP_HOME_URL);

      chrome.notifications.create(notifId, {
        type: 'basic',
        iconUrl: 'icons/icon128.png',
        title: `FAP • ${item.category}${timeSuffix}`,
        message: item.title,
        priority: 2,
      });
    }
  } else {
    const notifId = `fap_batch_${Date.now()}`;
    await saveNotificationTarget(notifId, FAP_HOME_URL);

    const previewLines = items
      .slice(0, 3)
      .map((i) => `• ${i.title}`)
      .join('\n');
    const more = items.length > 3 ? `\n...and ${items.length - 3} more` : '';

    chrome.notifications.create(notifId, {
      type: 'basic',
      iconUrl: 'icons/icon128.png',
      title: `FAP: ${items.length} new announcements`,
      message: `${previewLines}${more}`,
      priority: 2,
    });
  }
}

chrome.notifications.onClicked.addListener(async (notificationId) => {
  chrome.notifications.clear(notificationId);
  const targetUrl = await popNotificationTarget(notificationId);

  try {
    const fapTabs = await chrome.tabs.query({ url: 'https://fap.fpt.edu.vn/*' });
    if (fapTabs.length > 0) {
      const tab = fapTabs[0];
      const updateProps = { active: true };
      if (targetUrl && targetUrl !== FAP_HOME_URL && targetUrl !== tab.url) {
        updateProps.url = targetUrl;
      }
      await chrome.tabs.update(tab.id, updateProps);
      if (tab.windowId !== undefined) {
        await chrome.windows.update(tab.windowId, { focused: true });
      }
      return;
    }
  } catch (err) {
    console.warn('[FAP News Notifier] Không thể focus tab FAP:', err);
  }

  chrome.tabs.create({ url: targetUrl || FAP_HOME_URL });
});

// =========================================================================
// 3. WEBHOOK DISPATCHER (n8n / Discord / Custom JSON)
// =========================================================================

function buildWebhookPayload(webhookUrl, items, recipientEmail = '') {
  const isDiscord = /^https:\/\/(ptb\.|canary\.)?(discord|discordapp)\.com\/api\/webhooks\//i.test(
    webhookUrl
  );

  if (isDiscord) {
    return {
      content: `📢 **FAP has ${items.length} new announcement(s)**`,
      embeds: items.slice(0, 10).map((item) => ({
        title: item.title.slice(0, 256),
        url: item.url || FAP_HOME_URL,
        color: 0xf37021,
        fields: [
          { name: 'Category', value: item.category || 'General', inline: true },
          {
            name: 'Time',
            value: item.timestamp || (item.isPinned ? 'Pinned' : 'No timestamp'),
            inline: true,
          },
        ],
        timestamp: item.detectedAt || new Date().toISOString(),
      })),
    };
  }

  return {
    source: 'fap',
    recipientEmail: (recipientEmail || '').trim(),
    count: items.length,
    detectedAt: new Date().toISOString(),
    items,
  };
}

async function sendWebhook(webhookUrl, items, recipientEmail = '') {
  const url = (webhookUrl || '').trim();
  if (!url) return null;

  const at = new Date().toISOString();
  const isAppsScript = /^https:\/\/script\.google\.com\/macros\//i.test(url);

  if (isAppsScript && url === DEFAULT_WEBHOOK_URL && !(recipientEmail || '').trim()) {
    return {
      ok: false,
      status: 0,
      message: 'Please enter your recipient email first',
      at,
    };
  }

  try {
    const payload = buildWebhookPayload(url, items, recipientEmail);
    const response = await fetch(url, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        // Apps Script Web App nhận text/plain sạch hơn khi redirect 302
        'Content-Type': isAppsScript ? 'text/plain;charset=utf-8' : 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (isAppsScript && response.ok) {
      try {
        const json = await response.json();
        if (json && json.ok === false) {
          return {
            ok: false,
            status: response.status,
            message: json.error || 'Apps Script error',
            at,
          };
        }
        return {
          ok: true,
          status: response.status,
          message: json?.to ? `Emailed (${json.sent || items.length} item${(json.sent || items.length) > 1 ? 's' : ''})` : `HTTP ${response.status} OK`,
          at,
        };
      } catch {
        // Apps Script có thể trả text/HTML nếu chưa bật quyền "Anyone"
        return {
          ok: true,
          status: response.status,
          message: `HTTP ${response.status} OK`,
          at,
        };
      }
    }

    return {
      ok: response.ok,
      status: response.status,
      message: response.ok ? `HTTP ${response.status} OK` : `HTTP ${response.status} ${response.statusText}`,
      at,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      message: err?.message || 'Webhook connection error',
      at,
    };
  }
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function parseDetailHtmlInWorker(html, pageUrl) {
  if (!html) return { content: '', attachments: [] };

  // Ưu tiên lấy phần nội dung chính (<main> hoặc #ctl00_mainContent_divContent)
  let bodyHtml = html;
  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const classicMatch = html.match(/<div[^>]+id=["']ctl00_mainContent_divContent["'][^>]*>([\s\S]*?)<\/div>\s*<\/td>/i);
  if (classicMatch) {
    bodyHtml = classicMatch[1];
  } else if (mainMatch) {
    bodyHtml = mainMatch[1];
  } else {
    const bodyTag = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    if (bodyTag) bodyHtml = bodyTag[1];
  }

  // Bỏ script, style, nav, header, footer, aside, button
  bodyHtml = bodyHtml
    .replace(/<(script|style|nav|header|footer|aside|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<a\b[^>]*>\s*(?:Về danh sách|Back to list|Quay lại)\s*<\/a>/gi, '');

  // Trích xuất link tệp đính kèm / Google Forms / Drive
  const attachments = [];
  const seenUrls = new Set();
  const linkRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = linkRegex.exec(bodyHtml)) !== null) {
    const rawHref = decodeHtmlEntities(match[1]).trim();
    if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:')) continue;
    let absUrl = rawHref;
    try {
      absUrl = new URL(rawHref, pageUrl || FAP_HOME_URL).href;
    } catch {
      continue;
    }
    if (seenUrls.has(absUrl)) continue;
    if (
      /\.(pdf|docx?|xlsx?|pptx?|zip|rar|7z|png|jpe?g)(\?|$)/i.test(absUrl) ||
      /download|attachment|\/files?\/|storage|blob\.core\.windows\.net|drive\.google\.com|docs\.google\.com|forms\.gle|1drv\.ms|onedrive\.live\.com|sharepoint\.com/i.test(absUrl)
    ) {
      seenUrls.add(absUrl);
      const rawText = decodeHtmlEntities(match[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
      const isRawUrl = /^https?:\/\//i.test(rawText) || !rawText || rawText.length > 90;
      const kind = /drive\.google\.com\/drive\/folders|onedrive\.live\.com|1drv\.ms|sharepoint\.com|\/folders?\//i.test(absUrl)
        ? 'folder'
        : /docs\.google\.com\/forms|forms\.gle/i.test(absUrl)
        ? 'form'
        : /\.pdf(\?|$)/i.test(absUrl)
        ? 'pdf'
        : /\.(zip|rar|7z)(\?|$)/i.test(absUrl)
        ? 'archive'
        : 'file';
      const fallbackLabel =
        kind === 'folder' ? 'Shared Folder' : kind === 'form' ? 'Google Form' : kind === 'pdf' ? 'PDF Document' : 'Attachment';
      attachments.push({ kind, text: isRawUrl ? fallbackLabel : rawText, url: absUrl });
    }
  }

  // Chuyển các thẻ xuống dòng thành \n rồi bỏ thẻ HTML
  const text = decodeHtmlEntities(
    bodyHtml
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|tr|h[1-6]|section|article)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line) => line.length > 0 && !/^(về danh sách|back to list|quay lại)$/i.test(line))
    .join('\n')
    .slice(0, 6000);

  return { content: text, attachments };
}

async function fetchNewsDetailDirect(url) {
  if (!url || !/\/News\/Detail\/|NewsDetail\.aspx/i.test(url)) {
    return { content: '', attachments: [], authExpired: false };
  }
  try {
    const res = await fetch(url, { credentials: 'include', redirect: 'follow' });
    if (res.url && /\/Auth\/Login|feid\.fpt\.edu\.vn|Account\/Login/i.test(res.url)) {
      return { content: '', attachments: [], authExpired: true };
    }
    if (!res.ok) return { content: '', attachments: [], authExpired: false };
    const html = await res.text();
    if (/Login with FeID|Login with Google|Đăng nhập với FeID/i.test(html) && !/fap-news|NewsDetail/i.test(html)) {
      return { content: '', attachments: [], authExpired: true };
    }
    const parsed = parseDetailHtmlInWorker(html, res.url || url);
    return { ...parsed, authExpired: false };
  } catch {
    return { content: '', attachments: [], authExpired: false };
  }
}

async function ensureContentScriptAndSend(tabId, message) {
  try {
    return await chrome.tabs.sendMessage(tabId, message);
  } catch {
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ['content.js'],
      });
      return await chrome.tabs.sendMessage(tabId, message);
    } catch {
      return null;
    }
  }
}

async function detectEmailFromOpenFapTabs() {
  try {
    const tabs = await chrome.tabs.query({ url: 'https://fap.fpt.edu.vn/*' });
    tabs.sort((a, b) => Number(Boolean(b.active)) - Number(Boolean(a.active)));
    for (const t of tabs) {
      if (!t.id) continue;
      const res = await ensureContentScriptAndSend(t.id, { type: 'GET_STUDENT_EMAIL' });
      if (res?.ok && res.email) return res.email.trim();
    }
  } catch {
    // ignore
  }
  return '';
}

async function requestDetailsFromTab(tabId, urls) {
  const res = await ensureContentScriptAndSend(tabId, { type: 'FETCH_NEWS_DETAILS', urls });
  if (res?.ok && Array.isArray(res.details)) return res.details;
  return null;
}

async function enrichItemsWithDetails(preferredTabId, items) {
  if (!items || items.length === 0) return { items: [], authExpired: false };
  const targetItems = items.slice(0, 20);
  const urls = targetItems.map((i) => i.url || '');
  let fromTab = null;

  // 1. Ưu tiên lấy qua tab FAP đang mở (same-origin nên đi qua Cloudflare mượt mà)
  const candidateTabIds = [];
  if (preferredTabId) candidateTabIds.push(preferredTabId);
  try {
    const tabs = await chrome.tabs.query({ url: 'https://fap.fpt.edu.vn/*' });
    // Ưu tiên tab đang active
    tabs.sort((a, b) => Number(Boolean(b.active)) - Number(Boolean(a.active)));
    for (const t of tabs) {
      if (t.id && !candidateTabIds.includes(t.id)) candidateTabIds.push(t.id);
    }
  } catch {
    // ignore
  }

  for (const tid of candidateTabIds) {
    const details = await requestDetailsFromTab(tid, urls);
    if (details && details.some((d) => d && d.content)) {
      fromTab = details;
      break;
    }
  }

  // 2. Fallback: fetch trực tiếp từ Service Worker cho bất kỳ bài nào chưa có content
  let authExpired = false;
  const enriched = await Promise.all(
    targetItems.map(async (item, idx) => {
      const tabDetail = fromTab && fromTab[idx];
      if (tabDetail && (tabDetail.content || (tabDetail.images && tabDetail.images.length > 0))) {
        return {
          ...item,
          content: tabDetail.content || '',
          attachments: Array.isArray(tabDetail.attachments) ? tabDetail.attachments : [],
          images: Array.isArray(tabDetail.images) ? tabDetail.images : [],
        };
      }
      const direct = await fetchNewsDetailDirect(item.url);
      if (direct.authExpired) authExpired = true;
      return {
        ...item,
        content: direct.content || '',
        attachments: Array.isArray(direct.attachments) ? direct.attachments : [],
        images: Array.isArray(direct.images) ? direct.images : [],
      };
    })
  );

  return { items: enriched, authExpired };
}

// =========================================================================
// 4. XỬ LÝ DANH SÁCH TIN QUÉT ĐƯỢC TỪ CONTENT SCRIPT
// =========================================================================

async function handleNewsScanned(payload, senderTabId = null) {
  const incomingItems = Array.isArray(payload?.items) ? payload.items : [];
  const detectedEmail = typeof payload?.detectedEmail === 'string' ? payload.detectedEmail.trim() : '';
  const state = await getState();
  const nowIso = payload?.scannedAt || new Date().toISOString();

  // Tự động điền recipientEmail từ trang FAP nếu người dùng chưa tự nhập email khác
  let settingsChanged = false;
  if (detectedEmail && !state.settings.recipientEmail) {
    state.settings.recipientEmail = detectedEmail;
    settingsChanged = true;
  }

  if (incomingItems.length === 0) {
    if (settingsChanged) {
      await chrome.storage.local.set({ settings: state.settings });
    }
    return { seeded: false, newCount: 0 };
  }

  const nextMeta = {
    ...state.meta,
    lastScanAt: nowIso,
    lastScanCount: incomingItems.length,
    lastPageUrl: payload?.pageUrl || state.meta.lastPageUrl,
  };

  // FIRST-RUN SEEDING: Lần đầu tiên thấy dữ liệu -> lưu baseline & đánh dấu đã đọc, KHÔNG spam thông báo
  if (!state.hasSeeded) {
    const seededCache = incomingItems.slice(0, MAX_CACHE_ITEMS).map((item) => ({
      ...item,
      isUnread: false,
    }));
    const seededIds = seededCache.map((i) => i.id);

    const toSave = {
      hasSeeded: true,
      seenIds: seededIds,
      newsCache: seededCache,
      meta: nextMeta,
    };
    if (settingsChanged) toSave.settings = state.settings;
    await chrome.storage.local.set(toSave);

    return { seeded: true, newCount: 0, total: seededCache.length };
  }

  // So sánh chống trùng lặp theo id (hash của title + category + timestamp)
  const seenSet = new Set(state.seenIds);
  const newItems = [];
  const incomingById = new Map();

  for (const item of incomingItems) {
    if (!item?.id) continue;
    incomingById.set(item.id, item);
    if (!seenSet.has(item.id)) {
      seenSet.add(item.id);
      newItems.push(item);
    }
  }

  // Cập nhật trạng thái isUnread / isPinned cho tin cũ trong cache mà không coi là tin mới
  const updatedExisting = state.newsCache.map((oldItem) => {
    const fresh = incomingById.get(oldItem.id);
    if (!fresh) return oldItem;
    return {
      ...oldItem,
      isUnread: fresh.isUnread,
      isPinned: fresh.isPinned,
      url: fresh.url || oldItem.url,
    };
  });

  // Ghép tin mới + tin cũ, luôn sắp xếp theo thời gian đăng mới nhất lên đầu (tối đa 150 tin)
  const mergedCache = sortNewsNewestFirst([...newItems, ...updatedExisting]).slice(0, MAX_CACHE_ITEMS);
  const mergedSeenIds = [...newItems.map((i) => i.id), ...state.seenIds]
    .filter((id, idx, arr) => arr.indexOf(id) === idx)
    .slice(0, MAX_CACHE_ITEMS);

  // Lọc theo chuyên mục người dùng bật
  const filteredNewItems = newItems.filter((item) => {
    const key = item.categoryKey || 'khac';
    return state.settings.categories[key] !== false;
  });

  // Gửi thông báo Chrome nếu đang bật
  if (state.settings.enabled && filteredNewItems.length > 0) {
    await showNewsNotifications(filteredNewItems);
  }

  // Đẩy Gmail Apps Script / Webhook cho các tin mới chưa gắn cờ đã gửi
  const sentEmailSet = new Set(state.sentEmailIds);
  const unsentNewItems = filteredNewItems.filter((item) => !sentEmailSet.has(item.id));
  const newlySentIds = [];

  if (state.settings.enabled && state.settings.webhookUrl && unsentNewItems.length > 0) {
    const isDefaultRelay = state.settings.webhookUrl === DEFAULT_WEBHOOK_URL;
    if (!isDefaultRelay || (state.settings.recipientEmail || '').trim()) {
      const { items: enrichedItems } = await enrichItemsWithDetails(senderTabId, unsentNewItems);
      const hasAnyContent = enrichedItems.some((i) => Boolean(i.content));
      if (hasAnyContent) {
        nextMeta.lastWebhookStatus = await sendWebhook(
          state.settings.webhookUrl,
          enrichedItems,
          state.settings.recipientEmail
        );
        if (nextMeta.lastWebhookStatus?.ok) {
          for (const item of unsentNewItems) {
            newlySentIds.push(item.id);
            sentEmailSet.add(item.id);
          }
        }
      }
    }
  }

  const nextSentEmailIds = mergeUniqueIds(newlySentIds, state.sentEmailIds, MAX_SENT_EMAIL_IDS);

  // Đánh dấu đã đọc sau khi quét & đồng bộ cờ đã gửi mail (sentToEmail)
  const finalizedCache = mergedCache.map((item) => ({
    ...item,
    isUnread: false,
    sentToEmail: sentEmailSet.has(item.id),
  }));

  const finalSave = {
    seenIds: mergedSeenIds,
    sentEmailIds: nextSentEmailIds,
    newsCache: finalizedCache,
    meta: nextMeta,
  };
  if (settingsChanged) finalSave.settings = state.settings;
  await chrome.storage.local.set(finalSave);

  return {
    seeded: false,
    newCount: newItems.length,
    notifiedCount: filteredNewItems.length,
  };
}

// =========================================================================
// 5. MESSAGE ROUTER & LIFECYCLE
// =========================================================================

chrome.runtime.onInstalled.addListener(async () => {
  const state = await getState();
  if (DEFAULT_WEBHOOK_URL && !state.settings.webhookUrl) {
    state.settings.webhookUrl = DEFAULT_WEBHOOK_URL;
  }
  await chrome.storage.local.set({
    settings: state.settings,
    hasSeeded: state.hasSeeded,
    seenIds: state.seenIds,
    sentEmailIds: state.sentEmailIds,
    newsCache: state.newsCache,
    meta: state.meta,
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === 'NEWS_SCANNED') {
    const senderTabId = sender?.tab?.id ?? null;
    processQueue = processQueue
      .then(() => handleNewsScanned(message.payload, senderTabId))
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((err) => {
        console.error('[FAP News Notifier] Lỗi xử lý NEWS_SCANNED:', err);
        sendResponse({ ok: false, error: String(err) });
      });
    return true;
  }

  if (message.type === 'TEST_NOTIFICATION') {
    const notifId = `fap_test_${Date.now()}`;
    saveNotificationTarget(notifId, FAP_HOME_URL).then(() => {
      chrome.notifications.create(notifId, {
        type: 'basic',
        iconUrl: 'icons/icon128.png',
        title: 'FAP News Notifier • Test Notification',
        message: 'Extension is working properly. Click to open FAP.',
        priority: 2,
      });
      sendResponse({ ok: true });
    });
    return true;
  }

  if (message.type === 'TEST_WEBHOOK') {
    getState().then(async (state) => {
      const url = (message.webhookUrl || state.settings.webhookUrl || DEFAULT_WEBHOOK_URL).trim();
      let recipientEmail = (message.recipientEmail ?? state.settings.recipientEmail ?? '').trim();
      if (url === DEFAULT_WEBHOOK_URL && !recipientEmail) {
        recipientEmail = await detectEmailFromOpenFapTabs();
        if (recipientEmail) {
          state.settings.recipientEmail = recipientEmail;
          await chrome.storage.local.set({ settings: state.settings });
        }
      }
      const sampleItems = [
        {
          id: 'fn_test_sample',
          title: '[TEST] FAP News Notifier email delivery check',
          category: 'Thông tin chung',
          categoryKey: 'chung',
          timestamp: new Date().toLocaleDateString('vi-VN'),
          isPinned: false,
          isUnread: false,
          url: FAP_HOME_URL,
          content:
            'This is a test email from FAP News Notifier. When new announcements appear on FAP, their full content and attachment links will be delivered here automatically.',
          attachments: [],
          detectedAt: new Date().toISOString(),
        },
      ];

      const status = await sendWebhook(url, sampleItems, recipientEmail);
      await chrome.storage.local.set({
        meta: { ...state.meta, lastWebhookStatus: status },
      });
      sendResponse({ ok: Boolean(status?.ok), status });
    });
    return true;
  }

  if (message.type === 'SEND_LATEST_REAL_TO_EMAIL') {
    const count = Math.min(Math.max(Number(message.count) || 10, 1), 20);
    const onlyUnsent = message.onlyUnsent !== false;
    getState()
      .then(async (state) => {
        const url = (message.webhookUrl || state.settings.webhookUrl || '').trim();
        if (!url) {
          sendResponse({ ok: false, error: 'No Gmail Apps Script / Webhook URL set' });
          return;
        }
        const allCached = state.newsCache || [];
        if (allCached.length === 0) {
          sendResponse({ ok: false, error: 'No cached news yet. Open FAP homepage first.' });
          return;
        }

        const sentSet = new Set(state.sentEmailIds);
        const filteredPool = allCached.filter((item) => {
          const catKey = item.categoryKey || 'khac';
          if (state.settings.categories[catKey] === false) return false;
          if (onlyUnsent && (sentSet.has(item.id) || item.sentToEmail)) return false;
          return true;
        });
        const targetItems = filteredPool.slice(0, count);

        if (targetItems.length === 0) {
          sendResponse({ ok: true, sent: 0, skippedAll: true });
          return;
        }

        // Tìm 1 tab FAP đang mở để tải full nội dung bài viết bằng phiên đã đăng nhập
        let fapTabId = null;
        try {
          const tabs = await chrome.tabs.query({ url: 'https://fap.fpt.edu.vn/*' });
          if (tabs.length > 0) fapTabId = tabs[0].id;
        } catch {
          // Bỏ qua nếu không tìm thấy tab
        }

        const { items: enrichedItems, authExpired } = await enrichItemsWithDetails(fapTabId, targetItems);
        const hasContentCount = enrichedItems.filter(
          (i) => Boolean(i.content || (Array.isArray(i.images) && i.images.length > 0))
        ).length;
        if (hasContentCount === 0) {
          sendResponse({
            ok: false,
            error: authExpired
              ? 'FAP session expired — please log into FAP first'
              : 'Could not load article body — open a logged-in FAP tab and retry',
          });
          return;
        }
        let recipientEmail = (message.recipientEmail ?? state.settings.recipientEmail ?? '').trim();
        if (url === DEFAULT_WEBHOOK_URL && !recipientEmail) {
          recipientEmail = await detectEmailFromOpenFapTabs();
          if (recipientEmail) {
            state.settings.recipientEmail = recipientEmail;
            await chrome.storage.local.set({ settings: state.settings });
          } else {
            sendResponse({ ok: false, error: 'Please open FAP homepage or enter Recipient Email in System Settings' });
            return;
          }
        }
        const status = await sendWebhook(url, enrichedItems, recipientEmail);
        const newlySentIds = status?.ok ? enrichedItems.map((i) => i.id) : [];
        const nextSentEmailIds = mergeUniqueIds(newlySentIds, state.sentEmailIds, MAX_SENT_EMAIL_IDS);
        const nextSentSet = new Set(nextSentEmailIds);

        const updatedCache = (state.newsCache || []).map((item) => ({
          ...item,
          isUnread: false,
          sentToEmail: nextSentSet.has(item.id) || Boolean(item.sentToEmail),
        }));
        await chrome.storage.local.set({
          sentEmailIds: nextSentEmailIds,
          newsCache: sortNewsNewestFirst(updatedCache),
          meta: { ...state.meta, lastWebhookStatus: status },
        });
        sendResponse({
          ok: Boolean(status?.ok),
          sent: enrichedItems.length,
          hasContentCount,
          status,
        });
      })
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'SEND_SINGLE_ITEM_TO_EMAIL') {
    const itemId = message.itemId;
    getState()
      .then(async (state) => {
        const url = (message.webhookUrl || state.settings.webhookUrl || '').trim();
        if (!url) {
          sendResponse({ ok: false, error: 'No Gmail Apps Script / Webhook URL set' });
          return;
        }
        const target = (state.newsCache || []).find((i) => i.id === itemId);
        if (!target) {
          sendResponse({ ok: false, error: 'Item not found in cache' });
          return;
        }

        let fapTabId = null;
        try {
          const tabs = await chrome.tabs.query({ url: 'https://fap.fpt.edu.vn/*' });
          if (tabs.length > 0) fapTabId = tabs[0].id;
        } catch {
          // Bỏ qua nếu không tìm thấy tab
        }

        const { items: [enriched], authExpired } = await enrichItemsWithDetails(fapTabId, [target]);
        const hasBodyOrImages = Boolean(
          enriched?.content || (Array.isArray(enriched?.images) && enriched.images.length > 0)
        );
        if (!hasBodyOrImages) {
          sendResponse({
            ok: false,
            error: authExpired
              ? 'FAP session expired — please log into FAP first'
              : 'Could not load article body — open a logged-in FAP tab and retry',
          });
          return;
        }
        let recipientEmail = (message.recipientEmail ?? state.settings.recipientEmail ?? '').trim();
        if (url === DEFAULT_WEBHOOK_URL && !recipientEmail) {
          recipientEmail = await detectEmailFromOpenFapTabs();
          if (recipientEmail) {
            state.settings.recipientEmail = recipientEmail;
            await chrome.storage.local.set({ settings: state.settings });
          } else {
            sendResponse({ ok: false, error: 'Please open FAP homepage or enter Recipient Email in System Settings' });
            return;
          }
        }
        const status = await sendWebhook(url, [enriched], recipientEmail);
        const nextSentEmailIds = status?.ok
          ? mergeUniqueIds([itemId], state.sentEmailIds, MAX_SENT_EMAIL_IDS)
          : state.sentEmailIds;
        const nextSentSet = new Set(nextSentEmailIds);

        const updatedCache = (state.newsCache || []).map((item) => ({
          ...item,
          isUnread: item.id === itemId ? false : item.isUnread,
          sentToEmail: nextSentSet.has(item.id) || Boolean(item.sentToEmail),
        }));
        await chrome.storage.local.set({
          sentEmailIds: nextSentEmailIds,
          newsCache: sortNewsNewestFirst(updatedCache),
          meta: { ...state.meta, lastWebhookStatus: status },
        });
        sendResponse({
          ok: Boolean(status?.ok),
          hasContent: Boolean(enriched?.content),
          status,
        });
      })
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'RESET_CACHE') {
    chrome.storage.local
      .set({
        hasSeeded: false,
        seenIds: [],
        sentEmailIds: [],
        newsCache: [],
        meta: { ...DEFAULT_META },
      })
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message.type === 'TRIGGER_SCAN_FAP_TABS') {
    chrome.tabs
      .query({ url: 'https://fap.fpt.edu.vn/*' })
      .then(async (tabs) => {
        if (tabs.length === 0) {
          sendResponse({ ok: false, reason: 'NO_FAP_TAB' });
          return;
        }
        let totalFound = 0;
        for (const tab of tabs) {
          const res = await ensureContentScriptAndSend(tab.id, { type: 'SCAN_NOW' });
          if (res?.count) totalFound += res.count;
        }
        sendResponse({ ok: true, tabCount: tabs.length, totalFound });
      })
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  return false;
});
