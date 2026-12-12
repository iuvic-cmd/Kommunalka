'use strict';

// ---------- Конфигурация ----------
const STORAGE_KEY = 'kommunalka_payments';
const CURRENCY = 'MDL';

const UTILITY_TYPES = [
    { id: 'water',       label: 'Вода',          emoji: '💧' },
    { id: 'gas',         label: 'Газ',           emoji: '🔥' },
    { id: 'electricity', label: 'Электричество', emoji: '⚡' },
    { id: 'heating',     label: 'Отопление',     emoji: '🌡️' },
    { id: 'trash',       label: 'Вывоз мусора',  emoji: '🗑️' },
    { id: 'internet',    label: 'Интернет',      emoji: '📶' },
    { id: 'other',       label: 'Прочее',        emoji: '📄' },
];

const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const MONTHS_FULL = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const PAID_PREVIEW_LIMIT = 5;

// ---------- Состояние ----------
const state = {
    payments: [],
    tab: 'payments',
    filter: 'all',
    status: 'all',
    query: '',
    year: new Date().getFullYear(),
    editingId: null,
    showAllPaid: false,
    storageOk: true,
};

// ---------- Утилиты ----------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
}

const moneyFmt = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatMoney = n => `${moneyFmt.format(n)} ${CURRENCY}`;
const formatShort = n => (n >= 1000 ? `${Math.round(n / 100) / 10}к`.replace('.', ',') : String(Math.round(n)));

function uid() {
    return (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
}

function currentPeriod() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatPeriod(period) {
    const [y, m] = period.split('-');
    return `${MONTHS_FULL[Number(m) - 1] || m} ${y}`;
}

function formatDate(iso) {
    const d = new Date(iso);
    return isNaN(d) ? '' : d.toLocaleDateString('ru-RU');
}

function typeInfo(id) {
    return UTILITY_TYPES.find(t => t.id === id) || UTILITY_TYPES[UTILITY_TYPES.length - 1];
}

function parseAmount(str) {
    const n = Number(String(str).trim().replace(/\s/g, '').replace(',', '.'));
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

// ---------- Хранилище ----------
// Приводит запись (в том числе старого формата с полем `date`) к текущей схеме.
function normalize(p) {
    if (!p || typeof p !== 'object') return null;
    const amount = Number(p.amount);
    if (!Number.isFinite(amount)) return null;
    const createdAt = p.createdAt || p.date || new Date().toISOString();
    const isPaid = Boolean(p.isPaid);
    return {
        id: String(p.id || uid()),
        type: UTILITY_TYPES.some(t => t.id === p.type) ? p.type : 'other',
        amount,
        period: /^\d{4}-(0[1-9]|1[0-2])$/.test(p.period) ? p.period : String(createdAt).slice(0, 7),
        account: String(p.account || ''),
        note: String(p.note || ''),
        isPaid,
        createdAt,
        paidAt: isPaid ? (p.paidAt || p.date || createdAt) : null,
    };
}

function loadData() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        state.payments = (Array.isArray(parsed) ? parsed : []).map(normalize).filter(Boolean);
    } catch (e) {
        state.payments = [];
        state.storageOk = false;
    }
}

function saveData() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.payments));
    } catch (e) {
        if (state.storageOk) toast('Не удалось сохранить данные в браузере');
        state.storageOk = false;
    }
    renderAll();
}

// ---------- Рендер: общие куски ----------
function emptyState(emoji, title, text = '') {
    return `<div class="empty">
        <div class="empty-emoji">${emoji}</div>
        <div class="empty-title">${esc(title)}</div>
        ${text ? `<div>${esc(text)}</div>` : ''}
    </div>`;
}

function cardHTML(p, { withPayButton }) {
    const t = typeInfo(p.type);
    const when = p.isPaid && p.paidAt ? `Оплачено ${formatDate(p.paidAt)}` : '';
    return `
    <article class="card${p.isPaid ? ' is-paid' : ''}">
        <button type="button" class="card-main" data-action="edit" data-id="${esc(p.id)}" aria-label="Изменить: ${esc(t.label)}, ${esc(formatPeriod(p.period))}">
            <span class="card-icon" aria-hidden="true">${t.emoji}</span>
            <span class="card-info">
                <span class="card-title">${esc(t.label)}</span>
                <span class="card-sub">${esc(formatPeriod(p.period))}</span>
                ${p.account ? `<span class="card-sub">Л/с: ${esc(p.account)}</span>` : ''}
                ${p.note ? `<span class="card-sub card-note">${esc(p.note)}</span>` : ''}
                ${when ? `<span class="card-sub">${esc(when)}</span>` : ''}
            </span>
            <span class="card-right">
                <span class="card-amount">${esc(formatMoney(p.amount))}</span>
                ${p.isPaid
                    ? `<span class="badge paid">✓ Оплачено</span>`
                    : `<span class="badge unpaid">К оплате</span>`}
            </span>
        </button>
        ${withPayButton && !p.isPaid
            ? `<button type="button" class="btn-pay" data-action="pay" data-id="${esc(p.id)}">Отметить оплаченным</button>`
            : ''}
    </article>`;
}

// ---------- Рендер: Счета ----------
function renderPayments() {
    const summary = $('#payments-summary');
    const list = $('#payments-list');

    if (!state.payments.length) {
        summary.innerHTML = '';
        list.innerHTML = emptyState('📄', 'Счетов пока нет', 'Нажмите «+», чтобы добавить первый');
        return;
    }

    const byRecent = (a, b) => b.period.localeCompare(a.period) || b.createdAt.localeCompare(a.createdAt);
    const unpaid = state.payments.filter(p => !p.isPaid).sort(byRecent);
    const paid = state.payments.filter(p => p.isPaid)
        .sort((a, b) => String(b.paidAt).localeCompare(String(a.paidAt)));

    const debt = unpaid.reduce((s, p) => s + p.amount, 0);
    summary.innerHTML = unpaid.length
        ? `<div class="summary">
               <span>К оплате (${unpaid.length})</span>
               <strong>${esc(formatMoney(debt))}</strong>
           </div>`
        : `<div class="summary ok"><span>Всё оплачено</span><strong>🎉</strong></div>`;

    let html = '';
    if (unpaid.length) {
        html += `<h2 class="section-title">К оплате</h2>`;
        html += unpaid.map(p => cardHTML(p, { withPayButton: true })).join('');
    }
    if (paid.length) {
        const shown = state.showAllPaid ? paid : paid.slice(0, PAID_PREVIEW_LIMIT);
        html += `<h2 class="section-title">Оплачено</h2>`;
        html += shown.map(p => cardHTML(p, { withPayButton: false })).join('');
        if (paid.length > PAID_PREVIEW_LIMIT) {
            html += `<button type="button" class="btn-link" data-action="toggle-paid">
                ${state.showAllPaid ? 'Свернуть' : `Показать все (${paid.length})`}
            </button>`;
        }
    }
    list.innerHTML = html;
}

// ---------- Рендер: История ----------
function filteredPayments() {
    const q = state.query.trim().toLowerCase();
    return state.payments.filter(p => {
        if (state.filter !== 'all' && p.type !== state.filter) return false;
        if (state.status === 'paid' && !p.isPaid) return false;
        if (state.status === 'unpaid' && p.isPaid) return false;
        if (q) {
            const haystack = [
                typeInfo(p.type).label, p.period, formatPeriod(p.period),
                p.amount.toFixed(2), p.account, p.note,
            ].join(' ').toLowerCase();
            if (!haystack.includes(q)) return false;
        }
        return true;
    });
}

function renderHistory() {
    const container = $('#history-list');
    const items = filteredPayments()
        .sort((a, b) => b.period.localeCompare(a.period) || b.createdAt.localeCompare(a.createdAt));

    if (!items.length) {
        container.innerHTML = emptyState('🔍', 'Ничего не найдено');
        return;
    }

    const groups = new Map();
    items.forEach(p => {
        if (!groups.has(p.period)) groups.set(p.period, []);
        groups.get(p.period).push(p);
    });

    container.innerHTML = [...groups].map(([period, group]) => {
        const total = group.reduce((s, p) => s + p.amount, 0);
        return `<div class="group-head">
                    <h2 class="section-title">${esc(formatPeriod(period))}</h2>
                    <span class="group-total">${esc(formatMoney(total))}</span>
                </div>
                ${group.map(p => cardHTML(p, { withPayButton: false })).join('')}`;
    }).join('');
}

function buildFilterChips() {
    const chip = (id, label, active) =>
        `<button type="button" class="chip${active ? ' active' : ''}" data-filter="${id}" aria-pressed="${active}">${label}</button>`;
    $('#filter-chips').innerHTML =
        chip('all', 'Все', true) + UTILITY_TYPES.map(t => chip(t.id, `${t.emoji} ${esc(t.label)}`, false)).join('');
}

// ---------- Рендер: Статистика ----------
function renderYearSelect() {
    const years = new Set(state.payments.map(p => Number(p.period.slice(0, 4))));
    years.add(new Date().getFullYear());
    if (!years.has(state.year)) state.year = Math.max(...years);
    const sorted = [...years].sort((a, b) => b - a);
    $('#stats-year').innerHTML = sorted
        .map(y => `<option value="${y}"${y === state.year ? ' selected' : ''}>${y}</option>`).join('');
}

function renderStats() {
    renderYearSelect();
    const yearPrefix = `${state.year}-`;
    const inYear = state.payments.filter(p => p.period.startsWith(yearPrefix));

    const paid = inYear.filter(p => p.isPaid).reduce((s, p) => s + p.amount, 0);
    const debt = inYear.filter(p => !p.isPaid).reduce((s, p) => s + p.amount, 0);
    $('#stat-paid').textContent = formatMoney(paid);
    $('#stat-debt').textContent = formatMoney(debt);

    // График: 12 месяцев выбранного года
    const monthly = Array(12).fill(0);
    inYear.forEach(p => { monthly[Number(p.period.slice(5)) - 1] += p.amount; });
    const max = Math.max(...monthly);
    const chart = $('#chart');
    if (max === 0) {
        chart.innerHTML = `<div class="chart-empty">Нет данных за ${state.year} год</div>`;
        chart.setAttribute('aria-label', 'Нет данных');
    } else {
        chart.innerHTML = monthly.map((v, i) => `
            <div class="bar-col" title="${MONTHS_FULL[i]}: ${esc(formatMoney(v))}">
                <div class="bar-value">${v ? formatShort(v) : ''}</div>
                <div class="bar-track"><div class="bar" style="height:${(v / max) * 100}%"></div></div>
                <div class="bar-label">${MONTHS_SHORT[i]}</div>
            </div>`).join('');
        chart.setAttribute('aria-label',
            'Расходы по месяцам: ' + monthly.map((v, i) => v ? `${MONTHS_SHORT[i]} ${formatMoney(v)}` : '').filter(Boolean).join(', '));
    }

    // Разбивка по услугам
    const byType = UTILITY_TYPES
        .map(t => ({ t, sum: inYear.filter(p => p.type === t.id).reduce((s, p) => s + p.amount, 0) }))
        .filter(x => x.sum > 0)
        .sort((a, b) => b.sum - a.sum);
    const total = byType.reduce((s, x) => s + x.sum, 0);
    $('#breakdown').innerHTML = byType.length
        ? byType.map(({ t, sum }) => `
            <div class="break-row">
                <div class="break-head">
                    <span>${t.emoji} ${esc(t.label)}</span>
                    <span>${esc(formatMoney(sum))} · ${Math.round(sum / total * 100)}%</span>
                </div>
                <div class="break-track"><div class="break-fill" style="width:${sum / total * 100}%"></div></div>
            </div>`).join('')
        : `<div class="chart-empty">Нет данных</div>`;
}

function renderAll() {
    renderPayments();
    renderHistory();
    renderStats();
}

// ---------- Вкладки ----------
function switchTab(name) {
    state.tab = name;
    $$('.screen').forEach(s => s.classList.toggle('active', s.id === `screen-${name}`));
    $$('.nav-btn').forEach(b => {
        const active = b.dataset.tab === name;
        b.classList.toggle('active', active);
        if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    $('#fab').hidden = name === 'stats';
    window.scrollTo(0, 0);
}

// ---------- Форма ----------
const sheet = () => $('#sheet');

function lastAccountFor(type) {
    const last = state.payments
        .filter(p => p.type === type && p.account)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return last ? last.account : '';
}

function showFormError(msg) {
    const el = $('#form-error');
    el.textContent = msg || '';
    el.hidden = !msg;
}

function openForm(id = null) {
    state.editingId = id;
    const p = id ? state.payments.find(x => x.id === id) : null;
    showFormError('');

    $('#sheet-title').textContent = p ? 'Изменить счёт' : 'Новый счёт';
    $('#f-delete').hidden = !p;

    const type = p ? p.type : UTILITY_TYPES[0].id;
    $('#f-type').value = type;
    $('#f-amount').value = p ? String(p.amount).replace('.', ',') : '';
    $('#f-period').value = p ? p.period : currentPeriod();
    $('#f-account').value = p ? p.account : lastAccountFor(type);
    $('#f-note').value = p ? p.note : '';
    $('#f-paid').checked = p ? p.isPaid : false;

    sheet().showModal();
    if (!p) $('#f-amount').focus();
}

function closeForm() {
    if (sheet().open) sheet().close();
    state.editingId = null;
}

function submitForm(e) {
    e.preventDefault();
    const amount = parseAmount($('#f-amount').value);
    const period = $('#f-period').value;

    if (!(amount > 0)) return showFormError('Введите сумму больше нуля');
    if (amount > 10_000_000) return showFormError('Слишком большая сумма');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return showFormError('Выберите период');

    const isPaid = $('#f-paid').checked;
    const fields = {
        type: $('#f-type').value,
        amount,
        period,
        account: $('#f-account').value.trim(),
        note: $('#f-note').value.trim(),
        isPaid,
    };

    const existing = state.editingId && state.payments.find(x => x.id === state.editingId);
    if (existing) {
        const wasPaid = existing.isPaid;
        Object.assign(existing, fields);
        // дата оплаты меняется только при смене статуса
        existing.paidAt = isPaid ? (wasPaid ? existing.paidAt : new Date().toISOString()) : null;
    } else {
        const now = new Date().toISOString();
        state.payments.push({ id: uid(), ...fields, createdAt: now, paidAt: isPaid ? now : null });
    }

    closeForm();
    saveData();
}

function deleteCurrent() {
    const idx = state.payments.findIndex(x => x.id === state.editingId);
    if (idx < 0) return;
    const [removed] = state.payments.splice(idx, 1);
    closeForm();
    saveData();
    toast('Счёт удалён', () => {
        state.payments.splice(Math.min(idx, state.payments.length), 0, removed);
        saveData();
    });
}

function payPayment(id) {
    const p = state.payments.find(x => x.id === id);
    if (!p || p.isPaid) return;
    p.isPaid = true;
    p.paidAt = new Date().toISOString();
    saveData();
    toast('Отмечено как оплаченное', () => {
        p.isPaid = false;
        p.paidAt = null;
        saveData();
    });
}

// ---------- Уведомления ----------
let toastTimer = null;
function toast(text, undoFn = null) {
    const box = $('#toast');
    const undo = $('#toast-undo');
    $('#toast-text').textContent = text;
    undo.hidden = !undoFn;
    undo.onclick = () => { hideToast(); undoFn && undoFn(); };
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, undoFn ? 6000 : 3500);
}
function hideToast() {
    $('#toast').hidden = true;
}

// ---------- Экспорт / импорт ----------
function download(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportJSON() {
    const stamp = new Date().toISOString().slice(0, 10);
    download(`kommunalka-${stamp}.json`, JSON.stringify(state.payments, null, 2), 'application/json');
}

function exportCSV() {
    const csvCell = v => {
        let s = String(v ?? '');
        if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // защита от формул в Excel
        return `"${s.replace(/"/g, '""')}"`;
    };
    const header = ['Период', 'Услуга', `Сумма (${CURRENCY})`, 'Статус', 'Дата оплаты', 'Лицевой счёт', 'Примечание'];
    const rows = [...state.payments]
        .sort((a, b) => a.period.localeCompare(b.period))
        .map(p => [
            p.period, typeInfo(p.type).label, p.amount.toFixed(2).replace('.', ','),
            p.isPaid ? 'Оплачено' : 'К оплате', p.paidAt ? formatDate(p.paidAt) : '', p.account, p.note,
        ]);
    const csv = '﻿' + [header, ...rows].map(r => r.map(csvCell).join(';')).join('\r\n');
    download(`kommunalka-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8');
}

function importJSON(file) {
    const reader = new FileReader();
    reader.onerror = () => toast('Не удалось прочитать файл');
    reader.onload = () => {
        try {
            const data = JSON.parse(reader.result);
            if (!Array.isArray(data)) throw new Error('not array');
            const incoming = data.map(normalize).filter(Boolean);
            if (!incoming.length) return toast('В файле нет счетов');
            const byId = new Map(state.payments.map(p => [p.id, p]));
            let added = 0;
            incoming.forEach(p => { if (!byId.has(p.id)) added++; byId.set(p.id, p); });
            state.payments = [...byId.values()];
            saveData();
            toast(`Импортировано: ${incoming.length} (новых: ${added})`);
        } catch (e) {
            toast('Неверный формат файла');
        }
    };
    reader.readAsText(file);
}

// ---------- События ----------
function onClick(e) {
    const el = e.target.closest('[data-action], [data-tab], [data-filter], [data-status]');
    if (!el) return;

    if (el.dataset.tab) return switchTab(el.dataset.tab);

    if (el.dataset.filter) {
        state.filter = el.dataset.filter;
        $$('#filter-chips .chip').forEach(c => {
            const on = c === el;
            c.classList.toggle('active', on);
            c.setAttribute('aria-pressed', on);
        });
        return renderHistory();
    }

    if (el.dataset.status) {
        state.status = el.dataset.status;
        $$('#status-filter button').forEach(b => b.setAttribute('aria-pressed', b === el));
        return renderHistory();
    }

    switch (el.dataset.action) {
        case 'add': return openForm();
        case 'edit': return openForm(el.dataset.id);
        case 'pay': return payPayment(el.dataset.id);
        case 'close': return closeForm();
        case 'delete': return deleteCurrent();
        case 'toggle-paid': state.showAllPaid = !state.showAllPaid; return renderPayments();
        case 'export-json': return exportJSON();
        case 'export-csv': return exportCSV();
        case 'import': return $('#import-file').click();
    }
}

function init() {
    loadData();

    $('#f-type').innerHTML = UTILITY_TYPES
        .map(t => `<option value="${t.id}">${t.emoji} ${esc(t.label)}</option>`).join('');
    buildFilterChips();

    document.addEventListener('click', onClick);
    $('#payment-form').addEventListener('submit', submitForm);
    $('#search-input').addEventListener('input', e => { state.query = e.target.value; renderHistory(); });
    $('#stats-year').addEventListener('change', e => { state.year = Number(e.target.value); renderStats(); });
    $('#f-type').addEventListener('change', e => {
        // для нового счёта подставляем последний лицевой счёт этой услуги
        if (!state.editingId) $('#f-account').value = lastAccountFor(e.target.value);
    });
    $('#import-file').addEventListener('change', e => {
        const file = e.target.files[0];
        if (file) importJSON(file);
        e.target.value = '';
    });
    // клик по подложке закрывает окно
    sheet().addEventListener('click', e => { if (e.target === sheet()) closeForm(); });
    sheet().addEventListener('close', () => { state.editingId = null; });

    renderAll();
    switchTab('payments');
    if (!state.storageOk) toast('Хранилище браузера недоступно: данные не сохранятся');

    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
        navigator.serviceWorker.register('sw.js').catch(() => {});
    }
}

document.addEventListener('DOMContentLoaded', init);
