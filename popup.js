/**
 * FAP News Notifier - Popup Controller
 * Manages latest 10 news items, notification toggle, category filters, Gmail/Webhook, and manual tools.
 */

const FAP_HOME_URL = 'https://fap.fpt.edu.vn/';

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

const CATEGORY_LABELS = {
  dao_tao: 'Academic',
  khao_thi: 'Exam',
  tai_chinh: 'Finance',
  chung: 'General',
  dich_vu_sv: 'Student Svc',
  khac: 'Other',
};

const els = {
  toggleEnabled: document.getElementById('toggleEnabled'),
  statusSummary: document.getElementById('statusSummary'),
  lastScanText: document.getElementById('lastScanText'),
  unsentCount: document.getElementById('unsentCount'),
  unsentList: document.getElementById('unsentList'),
  sentCount: document.getElementById('sentCount'),
  sentList: document.getElementById('sentList'),
  categorySummary: document.getElementById('categorySummary'),
  categoryFilters: document.getElementById('categoryFilters'),
  recipientEmailInput: document.getElementById('recipientEmailInput'),
  btnSaveEmail: document.getElementById('btnSaveEmail'),
  webhookInput: document.getElementById('webhookInput'),
  webhookStatus: document.getElementById('webhookStatus'),
  btnSaveWebhook: document.getElementById('btnSaveWebhook'),
  btnTestWebhook: document.getElementById('btnTestWebhook'),
  btnSendLatestReal: document.getElementById('btnSendLatestReal'),
  btnTestNotif: document.getElementById('btnTestNotif'),
  btnResetCache: document.getElementById('btnResetCache'),
  btnScanNow: document.getElementById('btnScanNow'),
  btnOpenFap: document.getElementById('btnOpenFap'),
  toast: document.getElementById('toast'),
};

let toastTimer = null;
let currentSettings = structuredClone(DEFAULT_SETTINGS);

function sendBgMessage(message) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(message, (res) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        resolve(res || { ok: false, error: 'No response from background worker' });
      });
    } catch (err) {
      resolve({ ok: false, error: String(err) });
    }
  });
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.remove('show');
  }, 2400);
}

function formatRelativeTime(isoString) {
  if (!isoString) return 'Never scanned';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  return `Last scan: ${hh}:${mm} (${dd}/${mo})`;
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

function createNewsRow(item) {
  const row = document.createElement('div');
  row.className = item.sentToEmail ? 'news-item is-sent' : 'news-item';

  const body = document.createElement('div');
  body.className = 'news-body';

  const link = document.createElement('a');
  link.className = 'news-link';
  link.href = item.url || FAP_HOME_URL;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';

  const title = document.createElement('div');
  title.className = 'news-title';
  title.textContent = item.title;

  const meta = document.createElement('div');
  meta.className = 'news-meta';

  if (item.isPinned) {
    const pinBadge = document.createElement('span');
    pinBadge.className = 'badge badge-pin';
    pinBadge.textContent = 'Pinned';
    meta.appendChild(pinBadge);
  }

  const catBadge = document.createElement('span');
  catBadge.className = 'badge';
  catBadge.textContent = CATEGORY_LABELS[item.categoryKey] || item.category || 'General';
  meta.appendChild(catBadge);

  if (item.sentToEmail) {
    const mailBadge = document.createElement('span');
    mailBadge.className = 'badge badge-sent';
    mailBadge.textContent = '✓ Emailed';
    meta.appendChild(mailBadge);
  }

  if (item.timestamp) {
    const timeSpan = document.createElement('span');
    timeSpan.textContent = item.timestamp;
    meta.appendChild(timeSpan);
  }

  link.appendChild(title);
  link.appendChild(meta);
  body.appendChild(link);

  const sendBtn = document.createElement('button');
  sendBtn.type = 'button';
  sendBtn.className = 'btn-item-send';
  sendBtn.textContent = item.sentToEmail ? 'Resend' : 'Send';
  sendBtn.title = item.sentToEmail
    ? 'Already emailed — click to send again'
    : 'Send this announcement (with full content) to Gmail';
  sendBtn.addEventListener('click', async () => {
    const url = els.webhookInput.value.trim() || currentSettings.webhookUrl || DEFAULT_WEBHOOK_URL;
    const recipientEmail = els.recipientEmailInput.value.trim() || currentSettings.recipientEmail;
    const perm = await requestWebhookOriginPermission(url);
    if (!perm.ok) {
      showToast(perm.error);
      return;
    }
    sendBtn.disabled = true;
    sendBtn.textContent = '...';
    const res = await sendBgMessage({
      type: 'SEND_SINGLE_ITEM_TO_EMAIL',
      itemId: item.id,
      webhookUrl: url,
      recipientEmail,
    });
    sendBtn.disabled = false;
    sendBtn.textContent = item.sentToEmail ? 'Resend' : 'Send';
    if (res?.ok) {
      showToast(res.hasContent ? 'Sent with full content to Gmail' : 'Sent to Gmail');
    } else {
      showToast(res?.error || res?.status?.message || 'Failed to send email');
    }
    await loadState();
  });

  row.appendChild(body);
  row.appendChild(sendBtn);
  return row;
}

function renderNewsList(newsCache, sentEmailIds = []) {
  const sentSet = new Set(sentEmailIds);
  const allSorted = [...(newsCache || [])]
    .map((item) => ({
      ...item,
      sentToEmail: Boolean(item.sentToEmail || sentSet.has(item.id)),
    }))
    .sort((a, b) => {
      const ta = parseTimestampMs(a.timestamp);
      const tb = parseTimestampMs(b.timestamp);
      if (tb !== ta) return tb - ta;
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      return String(b.detectedAt || '').localeCompare(String(a.detectedAt || ''));
    });

  // Lọc cả Unsent News lẫn Sent History theo các Category Filters đang bật
  const filtered = allSorted.filter((item) => {
    const key = item.categoryKey || 'khac';
    return currentSettings.categories[key] !== false;
  });

  const unsentItems = filtered.filter((i) => !i.sentToEmail).slice(0, 10);
  const sentItems = filtered.filter((i) => i.sentToEmail).slice(0, 20);

  els.unsentCount.textContent = String(unsentItems.length);
  els.sentCount.textContent = String(sentItems.length);

  if (allSorted.length === 0) {
    els.btnSendLatestReal.textContent = '✉ Send Unsent';
    els.btnSendLatestReal.disabled = true;
  } else if (unsentItems.length === 0) {
    els.btnSendLatestReal.textContent = '✓ All Sent';
    els.btnSendLatestReal.disabled = true;
  } else {
    els.btnSendLatestReal.textContent = `✉ Send Unsent (${unsentItems.length})`;
    els.btnSendLatestReal.disabled = false;
  }

  // Render Unsent list
  els.unsentList.textContent = '';
  if (allSorted.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No news captured yet. Open https://fap.fpt.edu.vn/ to scan automatically.';
    els.unsentList.appendChild(empty);
  } else if (filtered.length === 0) {
    const emptyFilter = document.createElement('div');
    emptyFilter.className = 'empty-state';
    emptyFilter.textContent = 'No announcements match the selected category filters.';
    els.unsentList.appendChild(emptyFilter);
  } else if (unsentItems.length === 0) {
    const caughtUp = document.createElement('div');
    caughtUp.className = 'empty-state caught-up';
    caughtUp.textContent = '✓ All caught up — no unsent announcements.';
    els.unsentList.appendChild(caughtUp);
  } else {
    for (const item of unsentItems) {
      els.unsentList.appendChild(createNewsRow(item));
    }
  }

  // Render collapsible Sent History list
  els.sentList.textContent = '';
  if (sentItems.length === 0) {
    const emptySent = document.createElement('div');
    emptySent.className = 'empty-state';
    emptySent.textContent =
      allSorted.length > 0 && filtered.length === 0
        ? 'No sent items match the selected category filters.'
        : 'No emailed announcements yet.';
    els.sentList.appendChild(emptySent);
  } else {
    for (const item of sentItems) {
      els.sentList.appendChild(createNewsRow(item));
    }
  }
}

function renderWebhookStatus(webhookUrl, lastWebhookStatus) {
  els.webhookStatus.className = 'webhook-status';
  if (!webhookUrl) {
    els.webhookStatus.textContent = 'No webhook configured';
    return;
  }
  if (!lastWebhookStatus) {
    els.webhookStatus.textContent = 'URL saved (not sent yet)';
    return;
  }
  els.webhookStatus.classList.add(lastWebhookStatus.ok ? 'ok' : 'err');
  const timeStr = lastWebhookStatus.at
    ? formatRelativeTime(lastWebhookStatus.at).replace('Last scan: ', '')
    : '';
  els.webhookStatus.textContent = `${lastWebhookStatus.ok ? '✓' : '✕'} ${lastWebhookStatus.message}${timeStr ? ` • ${timeStr}` : ''}`;
}

async function loadState() {
  const data = await chrome.storage.local.get([
    'settings',
    'hasSeeded',
    'sentEmailIds',
    'newsCache',
    'meta',
  ]);
  currentSettings = {
    ...DEFAULT_SETTINGS,
    ...(data.settings || {}),
    categories: {
      ...DEFAULT_SETTINGS.categories,
      ...((data.settings && data.settings.categories) || {}),
    },
  };

  els.toggleEnabled.checked = currentSettings.enabled;
  const emailHint = currentSettings.recipientEmail ? ` • ${currentSettings.recipientEmail}` : '';
  els.statusSummary.textContent = currentSettings.enabled
    ? data.hasSeeded
      ? `Active${emailHint}`
      : 'Waiting for initial FAP scan'
    : 'Notifications paused';

  els.lastScanText.textContent = formatRelativeTime(data.meta?.lastScanAt);

  let enabledCatCount = 0;
  const catInputs = els.categoryFilters.querySelectorAll('input[data-cat]');
  catInputs.forEach((checkbox) => {
    const key = checkbox.getAttribute('data-cat');
    const isChecked = currentSettings.categories[key] !== false;
    checkbox.checked = isChecked;
    if (isChecked) enabledCatCount++;
  });
  if (els.categorySummary) {
    els.categorySummary.textContent =
      enabledCatCount === catInputs.length
        ? 'All enabled'
        : `${enabledCatCount}/${catInputs.length} selected`;
  }

  els.recipientEmailInput.value = currentSettings.recipientEmail || '';
  els.webhookInput.value = currentSettings.webhookUrl || DEFAULT_WEBHOOK_URL;
  renderWebhookStatus(currentSettings.webhookUrl || DEFAULT_WEBHOOK_URL, data.meta?.lastWebhookStatus);
  renderNewsList(data.newsCache || [], data.sentEmailIds || []);
}

async function saveSettings(partial) {
  currentSettings = {
    ...currentSettings,
    ...partial,
    categories: {
      ...currentSettings.categories,
      ...(partial.categories || {}),
    },
  };
  await chrome.storage.local.set({ settings: currentSettings });
}

async function requestWebhookOriginPermission(urlStr) {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, error: 'URL must start with https:// or http://' };
    }
    const origins = [`${parsed.origin}/*`];
    if (parsed.hostname === 'script.google.com') {
      origins.push('https://script.googleusercontent.com/*');
    }
    const alreadyGranted = await chrome.permissions.contains({ origins });
    if (alreadyGranted) return { ok: true };

    const granted = await chrome.permissions.request({ origins });
    return { ok: true, granted };
  } catch {
    return { ok: false, error: 'Invalid URL' };
  }
}

// =========================================================================
// EVENT LISTENERS
// =========================================================================

els.toggleEnabled.addEventListener('change', async () => {
  await saveSettings({ enabled: els.toggleEnabled.checked });
  showToast(els.toggleEnabled.checked ? 'Notifications enabled' : 'Notifications paused');
  await loadState();
});

els.categoryFilters.addEventListener('change', async (e) => {
  const target = e.target;
  if (!(target instanceof HTMLInputElement)) return;
  const key = target.getAttribute('data-cat');
  if (!key) return;
  await saveSettings({ categories: { [key]: target.checked } });
  showToast('Category filter updated');
  await loadState();
});

els.btnSaveEmail.addEventListener('click', async () => {
  const email = els.recipientEmailInput.value.trim();
  if (email && !/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(email)) {
    showToast('Please enter a valid email address');
    return;
  }
  await saveSettings({ recipientEmail: email });
  showToast(email ? `Recipient saved: ${email}` : 'Recipient email cleared');
  await loadState();
});

els.btnSaveWebhook.addEventListener('click', async () => {
  const url = els.webhookInput.value.trim();
  if (!url) {
    await saveSettings({ webhookUrl: DEFAULT_WEBHOOK_URL });
    showToast('Reset to built-in Gmail relay');
    await loadState();
    return;
  }

  const perm = await requestWebhookOriginPermission(url);
  if (!perm.ok) {
    showToast(perm.error);
    return;
  }

  await saveSettings({ webhookUrl: url });
  showToast(perm.granted === false ? 'URL saved (host permission declined)' : 'Webhook URL saved');
  await loadState();
});

els.btnTestWebhook.addEventListener('click', async () => {
  const url = els.webhookInput.value.trim() || currentSettings.webhookUrl || DEFAULT_WEBHOOK_URL;
  const recipientEmail = els.recipientEmailInput.value.trim() || currentSettings.recipientEmail;
  if (url === DEFAULT_WEBHOOK_URL && !recipientEmail) {
    showToast('Please enter your Recipient Email first');
    els.recipientEmailInput.focus();
    return;
  }

  const perm = await requestWebhookOriginPermission(url);
  if (!perm.ok) {
    showToast(perm.error);
    return;
  }

  els.btnTestWebhook.disabled = true;
  const res = await sendBgMessage({ type: 'TEST_WEBHOOK', webhookUrl: url, recipientEmail });
  els.btnTestWebhook.disabled = false;
  if (res?.ok) {
    showToast(`Sent OK (${res.status?.message || '200'})`);
  } else {
    showToast(`Send failed: ${res?.status?.message || res?.error || 'Error'}`);
  }
  await loadState();
});

els.btnSendLatestReal.addEventListener('click', async () => {
  const url = els.webhookInput.value.trim() || currentSettings.webhookUrl || DEFAULT_WEBHOOK_URL;
  const recipientEmail = els.recipientEmailInput.value.trim() || currentSettings.recipientEmail;

  const perm = await requestWebhookOriginPermission(url);
  if (!perm.ok) {
    showToast(perm.error);
    return;
  }

  els.btnSendLatestReal.disabled = true;
  const countToSend = Math.max(Number(els.unsentCount.textContent) || 10, 1);
  showToast('Fetching full content for unsent items & sending email...');
  const res = await sendBgMessage({
    type: 'SEND_LATEST_REAL_TO_EMAIL',
    count: countToSend,
    onlyUnsent: true,
    webhookUrl: url,
    recipientEmail,
  });
  els.btnSendLatestReal.disabled = false;
  if (res?.skippedAll) {
    showToast('All listed items have already been emailed');
  } else if (res?.ok) {
    showToast(`Sent ${res.sent} unsent item(s) (${res.hasContentCount} with full content)`);
  } else {
    showToast(res?.error || res?.status?.message || 'Failed to send email');
  }
  await loadState();
});

els.btnTestNotif.addEventListener('click', async () => {
  const res = await sendBgMessage({ type: 'TEST_NOTIFICATION' });
  if (res?.ok) {
    showToast('Test notification sent');
  } else {
    showToast('Failed to send notification');
  }
});

els.btnResetCache.addEventListener('click', async () => {
  const res = await sendBgMessage({ type: 'RESET_CACHE' });
  if (res?.ok) {
    showToast('Cache cleared — next scan will re-seed');
    await loadState();
  } else {
    showToast('Failed to reset cache');
  }
});

els.btnScanNow.addEventListener('click', async () => {
  els.btnScanNow.disabled = true;
  const res = await sendBgMessage({ type: 'TRIGGER_SCAN_FAP_TABS' });
  els.btnScanNow.disabled = false;
  if (res?.ok) {
    showToast(`Scanned ${res.tabCount} FAP tab(s) (${res.totalFound} items)`);
    await loadState();
  } else if (res?.reason === 'NO_FAP_TAB') {
    showToast('No open FAP tab found');
  } else {
    showToast('Scan failed — try reloading the FAP tab');
  }
});

els.btnOpenFap.addEventListener('click', () => {
  chrome.tabs.create({ url: FAP_HOME_URL });
});

chrome.storage.onChanged.addListener((_changes, area) => {
  if (area === 'local') {
    loadState();
  }
});

loadState();
