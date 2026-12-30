(function () {
  'use strict';

  var cfg = window.BLESSED_CONFIG || {};
  var API = String(cfg.apiBase || '').replace(/\/+$/, '');
  var REPO = cfg.repo || 'sedove2017-glitch/blessed-client';
  var ASSET_BASE = cfg.assetBase
    ? String(cfg.assetBase).replace(/\/+$/, '') + '/'
    : 'https://github.com/' + REPO + '/releases/latest/download/';

  var CONTACT_META = {
    telegram: { label: 'Telegram для связи', ph: '@username', hint: 'Например, @username или ссылка t.me/...' },
    discord: { label: 'Discord для связи', ph: 'username или ссылка на профиль', hint: 'Например, username или ссылка на профиль' },
    email: { label: 'Email для связи', ph: 'mail@example.com', hint: 'На этот адрес мы напишем для подтверждения оплаты' },
    other: { label: 'Контакт для связи', ph: 'Телефон, VK, Telegram...', hint: 'Любой удобный способ связи' }
  };

  var state = {
    site: null,
    tariffId: null,
    order: null,
    submitting: false,
    lookupBusy: false,
    pollTimer: null,
    pollToken: 0
  };

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtPrice(n) {
    return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }

  function pluralDays(n) {
    n = Number(n) || 0;
    var m10 = n % 10, m100 = n % 100, w;
    if (m10 === 1 && m100 !== 11) w = 'день';
    else if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) w = 'дня';
    else w = 'дней';
    return n + ' ' + w;
  }

  function fmtDateTime(ms) {
    if (!ms) return '';
    var d = new Date(ms);
    var date = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
    var time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    return date + ' в ' + time;
  }

  function fmtTime(ms) {
    if (!ms) return '';
    return new Date(ms).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  }

  function api(path, options) {
    return fetch(API + path, options).then(function (res) {
      return res.text().then(function (text) {
        var data = null;
        try { data = JSON.parse(text); } catch (e) { data = null; }
        if (!data) data = { ok: false, message: 'Ошибка сервера (HTTP ' + res.status + ')' };
        return data;
      });
    });
  }

  // ---------- toast / errors ----------

  var toastTimer = null;
  function toast(text, bad) {
    var el = $('toast');
    el.textContent = text;
    el.className = 'toast show ' + (bad ? 'bad' : 'good');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = 'toast'; }, 3800);
  }

  function showError(id, msg) {
    var el = $(id);
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  function hideError(id) {
    var el = $(id);
    if (el) el.classList.add('hidden');
  }

  function copyText(text, btn) {
    function done() {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = 'Скопировано';
      setTimeout(function () { btn.textContent = old; }, 1500);
    }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); done(); });
    } else {
      fallback();
      done();
    }
  }

  // ---------- links ----------

  function setupLinks() {
    var zipUrl = ASSET_BASE + encodeURIComponent(cfg.releaseZip || 'Blessed-26.3-beta.zip');
    $('heroDownload').href = zipUrl;
    $('downloadZip').href = zipUrl;
    $('allReleases').href = 'https://github.com/' + REPO + '/releases';
    $('downloadZip').addEventListener('click', function () { toast('Загрузка архива началась'); });
  }

  // ---------- nav / reveal ----------

  function setupNav() {
    var nav = $('nav'), links = $('navLinks'), burger = $('navBurger');
    function onScroll() { nav.classList.toggle('scrolled', window.scrollY > 8); }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });

    function close() {
      links.classList.remove('open');
      burger.classList.remove('open');
      burger.setAttribute('aria-expanded', 'false');
    }
    burger.addEventListener('click', function (ev) {
      ev.stopPropagation();
      var open = !links.classList.contains('open');
      links.classList.toggle('open', open);
      burger.classList.toggle('open', open);
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    links.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', close); });
    document.addEventListener('click', function (ev) {
      if (!links.classList.contains('open')) return;
      if (links.contains(ev.target) || burger.contains(ev.target)) return;
      close();
    });
  }

  function setupReveal() {
    var els = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('in'); });
      return;
    }
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -36px 0px' });
    els.forEach(function (el) { obs.observe(el); });
  }

  // ---------- site data ----------

  function loadSite() {
    return api('/api/site', { cache: 'no-store' }).then(function (data) {
      if (!data.ok) throw new Error(data.message || 'Сервер вернул ошибку');
      state.site = data;
      var list = data.tariffs || [];
      var exists = list.some(function (t) { return t.id === state.tariffId; });
      if (!state.tariffId || !exists) state.tariffId = list.length ? list[0].id : null;
      renderNotice(data);
      renderContacts(data);
      renderTariffs();
      updatePicked();
      updateSubmitState();
    }).catch(function (e) {
      var box = $('tariffs');
      box.innerHTML = '<div class="tariffs-msg"><span>Не удалось загрузить тарифы: ' + esc(e && e.message ? e.message : 'нет связи с сервером') + '</span><button class="btn btn-sm" type="button" id="retryTariffs">Повторить</button></div>';
      var btn = $('retryTariffs');
      if (btn) btn.addEventListener('click', loadSite);
      $('formHint').textContent = 'Тарифы временно недоступны — попробуйте обновить страницу позже.';
    });
  }

  function renderNotice(data) {
    var el = $('noticeBox');
    if (data.notice) {
      el.textContent = data.notice;
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  }

  function telegramHref(value) {
    if (/^https?:\/\//i.test(value)) return value;
    var handle = value.replace(/^@/, '').trim();
    return /^[A-Za-z0-9_]{4,32}$/.test(handle) ? 'https://t.me/' + handle : '';
  }

  function renderContacts(data) {
    var c = data.contacts || {};
    var items = [];
    if (c.telegram) items.push({ key: 'Telegram', text: c.telegram, href: telegramHref(c.telegram) });
    if (c.discord) items.push({ key: 'Discord', text: c.discord, href: /^https?:\/\//i.test(c.discord) ? c.discord : '' });
    if (c.email) items.push({ key: 'Email', text: c.email, href: 'mailto:' + c.email });
    var card = $('contactsCard'), list = $('contactsList');
    if (!items.length) { card.classList.add('hidden'); return; }
    list.innerHTML = items.map(function (it) {
      var inner = '<i>' + esc(it.key) + '</i>' + esc(it.text);
      return it.href
        ? '<a class="contact-chip" href="' + esc(it.href) + '" target="_blank" rel="noopener noreferrer">' + inner + '</a>'
        : '<span class="contact-chip">' + inner + '</span>';
    }).join('');
    card.classList.remove('hidden');
  }

  function isSoldOut() {
    return !state.site || state.site.salesOpen === false || Number(state.site.keysLeft) <= 0;
  }

  function renderTariffs() {
    var data = state.site;
    var box = $('tariffs');
    var soldOut = isSoldOut();
    var cur = data.currency || '₽';
    var html = '';
    (data.tariffs || []).forEach(function (t) {
      var sel = t.id === state.tariffId;
      html += '<button type="button" class="tariff' + (sel ? ' selected' : '') + '" data-tariff="' + esc(t.id) + '" aria-pressed="' + (sel ? 'true' : 'false') + '"' + (soldOut ? ' disabled' : '') + '>' +
        '<span class="tariff-check" aria-hidden="true"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 6.2l2.6 2.6L10 3.4"/></svg></span>' +
        '<div class="tariff-name">' + esc(t.name) + '</div>' +
        '<div class="tariff-price">' + fmtPrice(t.price) + ' <span class="cur">' + esc(cur) + '</span></div>' +
        '<div class="tariff-days">' + pluralDays(t.days) + ' доступа</div>' +
        (t.note ? '<div class="tariff-note">' + esc(t.note) + '</div>' : '') +
      '</button>';
    });
    box.innerHTML = html;
    box.querySelectorAll('.tariff').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.tariffId = btn.getAttribute('data-tariff');
        renderTariffs();
        updatePicked();
        updateSubmitState();
      });
    });
  }

  function selectedTariff() {
    if (!state.site || !state.tariffId) return null;
    var list = state.site.tariffs || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === state.tariffId) return list[i];
    return null;
  }

  function updatePicked() {
    var t = selectedTariff();
    var el = $('pickedTariff');
    if (!t) { el.innerHTML = '<span>Тариф не выбран</span>'; return; }
    var cur = (state.site && state.site.currency) || '₽';
    el.innerHTML = '<span>Выбран тариф</span> <b>' + esc(t.name) + ' · ' + fmtPrice(t.price) + ' ' + esc(cur) + '</b>';
  }

  function updateSubmitState() {
    var btn = $('submitOrder');
    var hint = $('formHint');
    var t = selectedTariff();
    var soldOut = isSoldOut();
    btn.disabled = !t || soldOut || state.submitting;
    btn.textContent = state.submitting ? 'Отправляем…' : 'Оформить заявку';
    if (!state.site) return;
    if (soldOut) {
      hint.textContent = 'Свободные ключи закончились. Напишите нам в контакты — сообщим, когда появятся.';
      hint.style.color = 'var(--warn)';
    } else {
      var left = Number(state.site.keysLeft);
      var leftText = isFinite(left) && left > 0 ? 'Свободных ключей: ' + left + ' · ' : '';
      hint.textContent = leftText + 'Автовыдача — ключ появится здесь сразу после подтверждения оплаты.';
      hint.style.color = '';
    }
  }

  // ---------- order form ----------

  function syncContactField() {
    var meta = CONTACT_META[$('contactType').value] || CONTACT_META.other;
    $('contactLabel').textContent = meta.label;
    $('contact').placeholder = meta.ph;
    $('contact').title = meta.hint;
  }

  function bindOrderForm() {
    $('contactType').addEventListener('change', syncContactField);
    syncContactField();

    $('orderForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      hideError('orderError');
      if (!state.site || !state.tariffId || state.submitting) return;
      var contactType = $('contactType').value;
      var contact = $('contact').value.trim();
      var note = $('note').value.trim();
      if (!selectedTariff()) { showError('orderError', 'Выберите тариф.'); return; }
      if (contact.length < 2) { showError('orderError', 'Укажите контакт для связи.'); return; }
      if (contactType === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) {
        showError('orderError', 'Проверьте адрес email — например, name@mail.ru.');
        return;
      }
      if (contactType === 'telegram' && !/^@?[A-Za-z0-9_]{4,32}$/.test(contact) && !/^https?:\/\//i.test(contact)) {
        showError('orderError', 'Telegram: укажите @username (от 5 символов) или ссылку вида https://t.me/...');
        return;
      }
      state.submitting = true;
      updateSubmitState();
      api('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tariffId: state.tariffId,
          contactType: contactType,
          contact: contact,
          note: note,
          website: $('hpWebsite').value
        })
      }).then(function (res) {
        state.submitting = false;
        updateSubmitState();
        if (!res || !res.ok) {
          if (res && res.error === 'sold_out') loadSite();
          showError('orderError', (res && res.message) || 'Не удалось создать заявку. Попробуйте ещё раз.');
          return;
        }
        var order = res.order;
        $('orderForm').reset();
        syncContactField();
        applyOrder(order, true);
        setOrderInUrl(order.id);
        $('lookupId').value = order.id;
        toast('Заявка ' + order.id + ' создана');
        scrollToOrder();
      }).catch(function () {
        state.submitting = false;
        updateSubmitState();
        showError('orderError', 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.');
      });
    });
  }

  function scrollToOrder() {
    var el = $('orderCard');
    if (el && el.scrollIntoView) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  // ---------- orders: render / poll ----------

  function normalizeOrderId(raw) {
    var s = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (s.indexOf('BL') === 0) s = s.slice(2);
    if (s.length === 8) return 'BL-' + s.slice(0, 4) + '-' + s.slice(4);
    return String(raw || '').trim().toUpperCase();
  }

  function setOrderInUrl(id) {
    try {
      var url = new URL(window.location.href);
      url.searchParams.set('order', id);
      window.history.replaceState(null, '', url.toString());
    } catch (e) {}
  }

  function stopPoll() {
    state.pollToken++;
    if (state.pollTimer) {
      clearTimeout(state.pollTimer);
      state.pollTimer = null;
    }
  }

  function schedulePoll(id) {
    stopPoll();
    var token = state.pollToken;
    var attempts = 0;
    function tick() {
      if (token !== state.pollToken) return;
      if (document.hidden) {
        state.pollTimer = setTimeout(tick, 4000);
        return;
      }
      attempts++;
      api('/api/order?id=' + encodeURIComponent(id), { cache: 'no-store' }).then(function (res) {
        if (token !== state.pollToken) return;
        if (res && res.ok && res.order) {
          state.order = res.order;
          renderOrder(res.order);
          if (res.order.status !== 'new') {
            stopPoll();
            if (res.order.status === 'confirmed') toast('Оплата подтверждена — ключ выдан!');
            else toast('Статус заявки обновлён');
            return;
          }
        }
        if (attempts < 150) state.pollTimer = setTimeout(tick, 7000);
      }).catch(function () {
        if (token === state.pollToken && attempts < 150) state.pollTimer = setTimeout(tick, 10000);
      });
    }
    state.pollTimer = setTimeout(tick, 6000);
  }

  function applyOrder(order, poll) {
    state.order = order;
    $('lookupId').value = order.id;
    renderOrder(order);
    if (order.status === 'new' && poll !== false) schedulePoll(order.id);
    else if (order.status !== 'new') stopPoll();
  }

  function statusLabel(status) {
    if (status === 'new') return 'Ожидает оплаты';
    if (status === 'confirmed') return 'Ключ выдан';
    if (status === 'rejected') return 'Отклонена';
    return status;
  }

  function renderOrder(order) {
    var box = $('orderResult');
    var cur = (state.site && state.site.currency) || '₽';
    var html = '<div class="order-head">' +
      '<span class="order-id">Заявка ' + esc(order.id) + '</span>' +
      '<span class="order-status ' + esc(order.status) + '">' + esc(statusLabel(order.status)) + '</span>' +
    '</div>';
    html += '<div class="order-tariff">Тариф: <b>' + esc(order.tariff.name) + '</b> · ' + pluralDays(order.tariff.days) +
      ' · ' + fmtPrice(order.tariff.price) + ' ' + esc(cur) + '</div>';

    if (order.status === 'new') {
      if (order.reservedUntil) {
        html += '<div class="order-msg">Заявка принята ' + esc(fmtDateTime(order.createdAt)) +
          '. Ключ закреплён за вами до ' + esc(fmtTime(order.reservedUntil)) + '. Оплатите заказ способом из раздела связи — после подтверждения оплаты ключ автоматически появится здесь, страница обновляется сама.</div>';
      } else {
        html += '<div class="order-msg">Заявка принята ' + esc(fmtDateTime(order.createdAt)) +
          '. Оплатите заказ способом из раздела связи — после подтверждения оплаты ключ автоматически появится здесь, страница обновляется сама.</div>';
      }
    } else if (order.status === 'confirmed' && order.key) {
      html += '<div class="order-msg good">Оплата подтверждена — ключ выдан автоматически. Скопируйте его и введите в лаунчере Blessed вместе с ником.</div>' +
        '<div class="key-box">' +
          '<div class="key-label">Ключ активации</div>' +
          '<div class="key-line">' +
            '<span class="key-value" id="keyValue">' + esc(order.key) + '</span>' +
            '<button type="button" class="key-copy" id="copyKey">Скопировать</button>' +
          '</div>' +
        '</div>';
    } else if (order.status === 'rejected') {
      html += '<div class="order-msg">Заявка отклонена. Если это ошибка — напишите нам в контакты или оставьте новую заявку с комментарием.</div>';
    }

    html += '<div class="order-foot">' +
      '<span class="order-time">Создана ' + esc(fmtDateTime(order.createdAt)) +
        (order.confirmedAt ? ' · подтверждена ' + esc(fmtDateTime(order.confirmedAt)) : '') + '</span>' +
      '<button type="button" class="link-btn" id="refreshOrder">Обновить статус</button>' +
    '</div>';

    box.innerHTML = html;
    box.classList.remove('hidden');

    var copyBtn = $('copyKey');
    if (copyBtn) copyBtn.addEventListener('click', function () { copyText(order.key, copyBtn); });
    var refreshBtn = $('refreshOrder');
    if (refreshBtn) refreshBtn.addEventListener('click', function () { fetchOrder(order.id, { manual: true }); });
  }

  function setLookupBusy(busy) {
    state.lookupBusy = busy;
    var btn = $('lookupBtn');
    btn.disabled = busy;
    btn.textContent = busy ? 'Проверяем…' : 'Проверить';
  }

  function fetchOrder(id, opts) {
    opts = opts || {};
    var manual = !!opts.manual;
    var normalized = normalizeOrderId(id);
    if (!/^BL-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalized)) {
      if (manual) showError('lookupError', 'Введите номер заявки в формате BL-XXXX-XXXX.');
      return Promise.resolve(false);
    }
    if (manual) {
      if (state.lookupBusy) return Promise.resolve(false);
      setLookupBusy(true);
      hideError('lookupError');
    }
    return api('/api/order?id=' + encodeURIComponent(normalized), { cache: 'no-store' }).then(function (res) {
      if (manual) setLookupBusy(false);
      if (!res || !res.ok) {
        if (manual) {
          showError('lookupError', (res && res.message) || 'Заявка не найдена. Проверьте номер.');
          if (opts.clearOnFail !== false) {
            $('orderResult').classList.add('hidden');
            stopPoll();
            state.order = null;
          }
        }
        return false;
      }
      $('lookupId').value = res.order.id;
      applyOrder(res.order, true);
      if (manual) {
        setOrderInUrl(res.order.id);
        if (opts.scroll) scrollToOrder();
      }
      return true;
    }).catch(function () {
      if (manual) {
        setLookupBusy(false);
        showError('lookupError', 'Нет связи с сервером. Попробуйте ещё раз.');
      }
      return false;
    });
  }

  function bindLookup() {
    $('lookupForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var id = $('lookupId').value;
      if (!id || !id.trim()) { showError('lookupError', 'Введите номер заявки, например BL-AB12-CD34.'); return; }
      fetchOrder(id, { manual: true });
    });
  }

  // ---------- init ----------

  function init() {
    setupLinks();
    setupNav();
    setupReveal();
    bindOrderForm();
    bindLookup();
    loadSite();

    var params = new URLSearchParams(window.location.search);
    var initial = params.get('order');
    if (initial && initial.trim()) {
      var normalized = normalizeOrderId(initial);
      $('lookupId').value = normalized;
      fetchOrder(normalized, { manual: false }).then(function (ok) {
        if (ok) setTimeout(scrollToOrder, 350);
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
