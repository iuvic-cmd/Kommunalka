'use strict';

// ---------- Конфигурация ----------
const STORAGE_KEY = 'kommunalka_payments';
const CURRENCY = 'MDL';

const TYPES_KEY = 'kommunalka_types';
const READING_DAY_KEY = 'kommunalka_reading_day';
const DEFAULT_READING_DAY = 15; // по умолчанию: с этого числа каждого месяца напоминаем передать показания
const NOTIFIED_KEY = 'kommunalka_notified';
const METERS_KEY = 'kommunalka_meters';
const READINGS_KEY = 'kommunalka_readings';

// Шаблоны для быстрого создания счётчика
const METER_PRESETS = [
    { name: 'Холодная вода', emoji: '💧', unit: 'м³' },
    { name: 'Горячая вода',  emoji: '♨️', unit: 'м³' },
    { name: 'Газ',           emoji: '🔥', unit: 'м³' },
    { name: 'Электричество', emoji: '⚡', unit: 'кВт·ч' },
];

// Стандартный список услуг. Пользователь может менять его в приложении.
const DEFAULT_TYPES = [
    { id: 'water',       label: 'Вода',           emoji: '💧' },
    { id: 'gas',         label: 'Газ',            emoji: '🔥' },
    { id: 'electricity', label: 'Электричество',  emoji: '⚡' },
    { id: 'heating',     label: 'Отопление',      emoji: '🌡️' },
    { id: 'trash',       label: 'Вывоз мусора',   emoji: '🗑️' },
    { id: 'internet',    label: 'Интернет',       emoji: '📶' },
    { id: 'mobile',      label: 'Мобильная связь', emoji: '📱' },
    { id: 'other',       label: 'Прочее',         emoji: '📄' },
];

const MONTHS_SHORT = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const MONTHS_FULL = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const PAID_PREVIEW_LIMIT = 5;

// ---------- Состояние ----------
const state = {
    types: [],
    payments: [],
    meters: [],
    readings: [],
    readingDay: DEFAULT_READING_DAY,
    expanded: new Set(),
    editingMeterId: null,
    editingReadingId: null,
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

const numFmt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 });
const formatNum = n => numFmt.format(n);
const round3 = n => Math.round(n * 1000) / 1000;

function parseNumber(str) {
    const n = Number(String(str).trim().replace(/\s/g, '').replace(',', '.'));
    return Number.isFinite(n) ? round3(n) : NaN;
}

function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// 'ГГГГ-ММ-ДД' -> 'ДД.ММ.ГГГГ' (без часовых поясов)
function formatDay(iso) {
    const [y, m, d] = String(iso).split('-');
    return `${d}.${m}.${y}`;
}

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
    return state.types.find(t => t.id === id)
        || state.types.find(t => t.id === 'other')
        || DEFAULT_TYPES[DEFAULT_TYPES.length - 1];
}

function parseAmount(str) {
    const n = Number(String(str).trim().replace(/\s/g, '').replace(',', '.'));
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

// ---------- Список услуг ----------
function firstGrapheme(str) {
    const text = String(str || '').trim();
    if (!text) return '';
    if (window.Intl && Intl.Segmenter) {
        const first = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)[Symbol.iterator]().next();
        return first.done ? '' : first.value.segment;
    }
    return Array.from(text)[0];
}

function validType(t) {
    return t && typeof t.id === 'string' && t.id && typeof t.label === 'string' && t.label.trim();
}

function loadTypes() {
    let types = null;
    try {
        const parsed = JSON.parse(localStorage.getItem(TYPES_KEY));
        if (Array.isArray(parsed)) {
            types = parsed.filter(validType).map(t => ({
                id: t.id, label: t.label.trim().slice(0, 30), emoji: firstGrapheme(t.emoji) || '📄',
            }));
        }
    } catch (e) { /* используем стандартный список */ }
    if (!types || !types.length) types = DEFAULT_TYPES.map(t => ({ ...t }));
    if (!types.some(t => t.id === 'other')) types.push({ ...DEFAULT_TYPES[DEFAULT_TYPES.length - 1] });
    state.types = types;
}

function saveTypes() {
    try { localStorage.setItem(TYPES_KEY, JSON.stringify(state.types)); }
    catch (e) { state.storageOk = false; }
}

function mergeTypes(incoming) {
    incoming.filter(validType).forEach(t => {
        if (!state.types.some(x => x.id === t.id)) {
            const other = state.types.findIndex(x => x.id === 'other');
            state.types.splice(other < 0 ? state.types.length : other, 0,
                { id: t.id, label: t.label.trim().slice(0, 30), emoji: firstGrapheme(t.emoji) || '📄' });
        }
    });
    saveTypes();
    refreshTypesUI();
}

// ---------- Хранилище ----------
// Приводит запись (в том числе старого формата с полем `date`) к текущей схеме.
function normalize(p) {
    if (!p || typeof p !== 'object') return null;
    // сумма необязательна: null = «ещё неизвестна»
    let amount = null;
    if (p.amount !== null && p.amount !== undefined && p.amount !== '') {
        amount = Number(p.amount);
        if (!Number.isFinite(amount)) return null;
    }
    const createdAt = p.createdAt || p.date || new Date().toISOString();
    const isPaid = Boolean(p.isPaid);
    return {
        id: String(p.id || uid()),
        type: state.types.some(t => t.id === p.type) ? p.type : 'other',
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

function normalizeMeter(m) {
    if (!m || typeof m !== 'object') return null;
    const name = String(m.name || '').trim().slice(0, 30);
    if (!name) return null;
    const tariff = m.tariff === null || m.tariff === undefined || m.tariff === '' ? null : Number(m.tariff);
    return {
        id: String(m.id || uid()),
        name,
        emoji: firstGrapheme(m.emoji) || '🔢',
        unit: String(m.unit || '').trim().slice(0, 8) || 'ед.',
        tariff: Number.isFinite(tariff) && tariff > 0 ? tariff : null,
        number: String(m.number || '').trim().slice(0, 40),
        createdAt: m.createdAt || new Date().toISOString(),
    };
}

function normalizeReading(r) {
    if (!r || typeof r !== 'object') return null;
    const value = Number(r.value);
    if (r.value === null || r.value === '' || !Number.isFinite(value) || value < 0) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return null;
    return {
        id: String(r.id || uid()),
        meterId: String(r.meterId || ''),
        value,
        date: r.date,
        note: String(r.note || ''),
        reset: Boolean(r.reset),
        createdAt: r.createdAt || new Date().toISOString(),
    };
}

function validDay(n) {
    return Number.isInteger(n) && n >= 1 && n <= 28;
}

function loadReadingDay() {
    try {
        const n = Number(localStorage.getItem(READING_DAY_KEY));
        if (validDay(n)) state.readingDay = n;
    } catch (e) { /* значение по умолчанию */ }
}

function setReadingDay(n) {
    if (!validDay(n)) return;
    state.readingDay = n;
    try { localStorage.setItem(READING_DAY_KEY, String(n)); }
    catch (e) { state.storageOk = false; }
    try { localStorage.removeItem(NOTIFIED_KEY); } catch (e) { /* не страшно */ }
    renderAll();
    maybeNotify();
}

function loadMeters() {
    try {
        const m = JSON.parse(localStorage.getItem(METERS_KEY));
        state.meters = (Array.isArray(m) ? m : []).map(normalizeMeter).filter(Boolean);
        const r = JSON.parse(localStorage.getItem(READINGS_KEY));
        const ids = new Set(state.meters.map(x => x.id));
        state.readings = (Array.isArray(r) ? r : []).map(normalizeReading).filter(x => x && ids.has(x.meterId));
    } catch (e) {
        state.meters = [];
        state.readings = [];
        state.storageOk = false;
    }
}

function saveMeterData() {
    try {
        localStorage.setItem(METERS_KEY, JSON.stringify(state.meters));
        localStorage.setItem(READINGS_KEY, JSON.stringify(state.readings));
    } catch (e) {
        if (state.storageOk) toast('Не удалось сохранить данные в браузере');
        state.storageOk = false;
    }
    renderAll();
}

// Показания счётчика по порядку (старые → новые) с расходом относительно предыдущего.
function readingsWithDelta(meterId) {
    const list = state.readings
        .filter(r => r.meterId === meterId)
        .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
    return list.map((r, i) => ({
        r,
        delta: i > 0 && !r.reset ? round3(r.value - list[i - 1].value) : null,
    }));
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
                ${p.amount != null
                    ? `<span class="card-amount">${esc(formatMoney(p.amount))}</span>`
                    : `<span class="card-amount no-amount">Сумма не указана</span>`}
                ${p.isPaid
                    ? `<span class="badge paid">✓ Оплачено</span>`
                    : `<span class="badge unpaid">К оплате</span>`}
            </span>
        </button>
        ${withPayButton && !p.isPaid
            ? (p.amount != null
                ? `<button type="button" class="btn-pay" data-action="pay" data-id="${esc(p.id)}">Отметить оплаченным</button>`
                : `<button type="button" class="btn-pay secondary" data-action="edit" data-id="${esc(p.id)}">Указать сумму</button>`)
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

    const debt = unpaid.reduce((s, p) => s + (p.amount || 0), 0);
    const unknown = unpaid.filter(p => p.amount == null).length;
    summary.innerHTML = unpaid.length
        ? `<div class="summary">
               <span>К оплате (${unpaid.length})${unknown ? `<small>без суммы: ${unknown}</small>` : ''}</span>
               <strong>${debt > 0 || !unknown ? esc(formatMoney(debt)) : '—'}</strong>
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
                p.amount != null ? p.amount.toFixed(2) : '', p.account, p.note,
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
        const total = group.reduce((s, p) => s + (p.amount || 0), 0);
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
    if (state.filter !== 'all' && !state.types.some(t => t.id === state.filter)) state.filter = 'all';
    $('#filter-chips').innerHTML =
        chip('all', 'Все', state.filter === 'all') +
        state.types.map(t => chip(t.id, `${t.emoji} ${esc(t.label)}`, state.filter === t.id)).join('');
}

// ---------- Напоминание о показаниях ----------
// Счётчики, по которым в текущем месяце нет показаний, начиная с READING_DAY.
function metersDue() {
    if (new Date().getDate() < state.readingDay) return [];
    const period = currentPeriod();
    return state.meters.filter(m => !state.readings.some(r => r.meterId === m.id && r.date.slice(0, 7) === period));
}

function renderReminder() {
    const due = metersDue();
    $('#meters-dot').hidden = !due.length;
    const box = $('#reminder');
    if (!due.length) { box.innerHTML = ''; return; }
    const names = due.map(m => m.name).join(', ');
    box.innerHTML = `<div class="reminder due" role="status">
        <span>Пора передать показания<small>${esc(names)}</small></span>
        ${state.tab === 'meters' ? '' : '<button type="button" data-action="goto-meters">Открыть</button>'}
    </div>`;
}

function updateNotifyButton() {
    $('#notify-btn').hidden = !('Notification' in window) || Notification.permission !== 'default';
}

async function enableNotify() {
    if (!('Notification' in window)) return toast('Браузер не поддерживает уведомления');
    const result = await Notification.requestPermission();
    updateNotifyButton();
    if (result === 'granted') { toast('Уведомления включены'); maybeNotify(); }
    else toast('Уведомления не разрешены в браузере');
}

// Системное уведомление: не чаще раза в день, при открытии приложения.
async function maybeNotify() {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const due = metersDue();
    if (!due.length) return;
    const today = todayISO();
    try { if (localStorage.getItem(NOTIFIED_KEY) === today) return; } catch (e) { return; }
    const title = 'Пора передать показания';
    const options = { body: due.map(m => m.name).join(', '), icon: 'icon-192.png', tag: 'readings' };
    try {
        const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
        if (reg) await reg.showNotification(title, options); else new Notification(title, options);
        localStorage.setItem(NOTIFIED_KEY, today);
    } catch (e) { /* уведомления недоступны */ }
}

// ---------- Рендер: Счётчики ----------
function deltaText(delta, meter) {
    return `${delta > 0 ? '+' : ''}${formatNum(delta)} ${meter.unit}`;
}

function costText(delta, meter) {
    return meter.tariff && delta > 0 ? `≈ ${formatMoney(delta * meter.tariff)}` : '';
}

function meterCardHTML(m) {
    const items = readingsWithDelta(m.id);
    const last = items[items.length - 1];
    const open = state.expanded.has(m.id);
    const sentThisMonth = last && last.r.date.slice(0, 7) === currentPeriod();

    const info = last
        ? `<span class="card-sub">Последнее: ${esc(formatNum(last.r.value))} ${esc(m.unit)} · ${esc(formatDay(last.r.date))}</span>`
        : `<span class="card-sub">Показаний пока нет</span>`;
    const right = last && last.delta !== null
        ? `<span class="card-delta">${esc(deltaText(last.delta, m))}</span>${costText(last.delta, m) ? `<span class="card-cost">${esc(costText(last.delta, m))}</span>` : ''}`
        : '';

    const history = open && items.length
        ? `<div class="reading-list">${[...items].reverse().map(({ r, delta }) => {
            const sub = r.reset ? 'Замена счётчика' : (delta === null ? 'Первое показание' : '');
            const cost = delta !== null ? costText(delta, m) : '';
            return `<button type="button" class="reading-row" data-action="edit-reading" data-id="${esc(r.id)}" aria-label="Изменить показание от ${esc(formatDay(r.date))}">
                <span class="reading-main">
                    <span class="reading-date">${esc(formatDay(r.date))}</span>
                    ${sub ? `<span class="reading-sub">${esc(sub)}</span>` : ''}
                    ${r.note ? `<span class="reading-sub card-note">${esc(r.note)}</span>` : ''}
                </span>
                <span class="reading-side">
                    <span class="reading-value">${esc(formatNum(r.value))} ${esc(m.unit)}</span>
                    ${delta !== null ? `<span class="reading-delta">${esc(deltaText(delta, m))}${cost ? ' · ' + esc(cost) : ''}</span>` : ''}
                </span>
            </button>`;
        }).join('')}</div>`
        : '';

    return `
    <article class="card">
        <button type="button" class="card-main" data-action="edit-meter" data-id="${esc(m.id)}" aria-label="Изменить счётчик: ${esc(m.name)}">
            <span class="card-icon" aria-hidden="true">${esc(m.emoji)}</span>
            <span class="card-info">
                <span class="card-title">${esc(m.name)}</span>
                ${m.number ? `<span class="card-sub">№ ${esc(m.number)}</span>` : ''}
                ${info}
            </span>
            <span class="card-right">
                ${right}
                ${sentThisMonth
                    ? `<span class="badge paid">✓ Передано</span>`
                    : (new Date().getDate() >= state.readingDay
                        ? `<span class="badge unpaid">Пора передать</span>`
                        : `<span class="card-cost">Передать с ${state.readingDay} числа</span>`)}
            </span>
        </button>
        <div class="btn-row">
            <button type="button" class="btn-pay" data-action="add-reading" data-id="${esc(m.id)}">Внести показание</button>
            ${items.length ? `<button type="button" class="btn-pay secondary" data-action="toggle-meter" data-id="${esc(m.id)}" aria-expanded="${open}">История (${items.length})</button>` : ''}
        </div>
        ${history}
    </article>`;
}

function renderMeters() {
    $('#meters-list').innerHTML = state.meters.length
        ? state.meters.map(meterCardHTML).join('')
        : emptyState('🔢', 'Счётчиков пока нет', 'Добавьте счётчик воды, газа или электричества и вносите показания');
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

    const paid = inYear.filter(p => p.isPaid).reduce((s, p) => s + (p.amount || 0), 0);
    const debt = inYear.filter(p => !p.isPaid).reduce((s, p) => s + (p.amount || 0), 0);
    $('#stat-paid').textContent = formatMoney(paid);
    $('#stat-debt').textContent = formatMoney(debt);

    // График: 12 месяцев выбранного года
    const monthly = Array(12).fill(0);
    inYear.forEach(p => { monthly[Number(p.period.slice(5)) - 1] += p.amount || 0; });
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
    const byType = state.types
        .map(t => ({ t, sum: inYear.filter(p => p.type === t.id).reduce((s, p) => s + (p.amount || 0), 0) }))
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
    renderMeters();
    renderStats();
    renderReminder();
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
    $('#fab').setAttribute('aria-label', name === 'meters' ? 'Внести показание' : 'Добавить счёт');
    window.scrollTo(0, 0);
    renderReminder();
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

    const type = p ? p.type : state.types[0].id;
    $('#f-type').value = type;
    $('#f-amount').value = p && p.amount != null ? String(p.amount).replace('.', ',') : '';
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
    const rawAmount = $('#f-amount').value.trim();
    const amount = rawAmount === '' ? null : parseAmount(rawAmount);
    const period = $('#f-period').value;
    const isPaid = $('#f-paid').checked;

    if (amount !== null && !(amount > 0)) return showFormError('Сумма должна быть больше нуля (или оставьте поле пустым)');
    if (amount > 10_000_000) return showFormError('Слишком большая сумма');
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return showFormError('Выберите период');
    if (isPaid && amount === null) return showFormError('Чтобы отметить счёт оплаченным, укажите сумму');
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
    if (p.amount == null) return openForm(id);
    p.isPaid = true;
    p.paidAt = new Date().toISOString();
    saveData();
    toast('Отмечено как оплаченное', () => {
        p.isPaid = false;
        p.paidAt = null;
        saveData();
    });
}

// ---------- Форма счётчика ----------
const meterSheet = () => $('#meter-sheet');

function showMeterError(msg) {
    const el = $('#meter-error');
    el.textContent = msg || '';
    el.hidden = !msg;
}

function fillMeterForm(v) {
    $('#m-name').value = v.name;
    $('#m-emoji').value = v.emoji;
    $('#m-unit').value = v.unit;
}

function openMeterForm(id = null) {
    state.editingMeterId = id;
    const m = id ? state.meters.find(x => x.id === id) : null;
    showMeterError('');
    $('#meter-title').textContent = m ? 'Изменить счётчик' : 'Новый счётчик';
    $('#m-delete').hidden = !m;
    $('#meter-presets').hidden = Boolean(m);
    $('#meter-presets').innerHTML = METER_PRESETS.map((p, i) =>
        `<button type="button" class="chip" data-preset="${i}">${p.emoji} ${esc(p.name)}</button>`).join('');
    fillMeterForm(m ? m : { name: '', emoji: '', unit: '' });
    $('#m-tariff').value = m && m.tariff ? String(m.tariff).replace('.', ',') : '';
    $('#m-number').value = m ? m.number : '';
    meterSheet().showModal();
    if (!m) $('#m-name').focus();
}

function closeMeterForm() {
    if (meterSheet().open) meterSheet().close();
    state.editingMeterId = null;
}

function submitMeter(e) {
    e.preventDefault();
    const name = $('#m-name').value.trim();
    const unit = $('#m-unit').value.trim();
    const rawTariff = $('#m-tariff').value.trim();
    const tariff = rawTariff === '' ? null : parseAmount(rawTariff);
    if (!name) return showMeterError('Укажите название');
    if (!unit) return showMeterError('Укажите единицу измерения, например м³');
    if (tariff !== null && !(tariff > 0)) return showMeterError('Тариф должен быть больше нуля (или оставьте поле пустым)');

    const fields = {
        name: name.slice(0, 30),
        emoji: firstGrapheme($('#m-emoji').value) || '🔢',
        unit: unit.slice(0, 8),
        tariff,
        number: $('#m-number').value.trim().slice(0, 40),
    };
    const existing = state.editingMeterId && state.meters.find(x => x.id === state.editingMeterId);
    if (existing) Object.assign(existing, fields);
    else state.meters.push({ id: uid(), ...fields, createdAt: new Date().toISOString() });

    closeMeterForm();
    saveMeterData();
}

function deleteMeter() {
    const idx = state.meters.findIndex(x => x.id === state.editingMeterId);
    if (idx < 0) return;
    const meter = state.meters[idx];
    const own = state.readings.filter(r => r.meterId === meter.id);
    const msg = own.length
        ? `Удалить счётчик «${meter.name}» вместе с показаниями (${own.length})?`
        : `Удалить счётчик «${meter.name}»?`;
    if (!confirm(msg)) return;
    state.meters.splice(idx, 1);
    state.readings = state.readings.filter(r => r.meterId !== meter.id);
    state.expanded.delete(meter.id);
    closeMeterForm();
    saveMeterData();
    toast('Счётчик удалён', () => {
        state.meters.splice(Math.min(idx, state.meters.length), 0, meter);
        state.readings.push(...own);
        saveMeterData();
    });
}

// ---------- Форма показания ----------
const readingSheet = () => $('#reading-sheet');

function showReadingError(msg) {
    const el = $('#reading-error');
    el.textContent = msg || '';
    el.hidden = !msg;
}

// Соседние показания по дате (без редактируемого).
function neighbours(meterId, date, excludeId) {
    const list = readingsWithDelta(meterId).map(x => x.r).filter(r => r.id !== excludeId);
    const prev = [...list].reverse().find(r => r.date <= date) || null;
    const next = list.find(r => r.date > date) || null;
    return { prev, next };
}

function updateReadingHint() {
    const meterId = $('#r-meter').value;
    const m = state.meters.find(x => x.id === meterId);
    const date = $('#r-date').value || todayISO();
    const { prev } = neighbours(meterId, date, state.editingReadingId);
    $('#r-hint').textContent = m && prev
        ? `Предыдущее: ${formatNum(prev.value)} ${m.unit} от ${formatDay(prev.date)}`
        : (m ? `Единица: ${m.unit}. Это будет первое показание.` : '');
}

function openReadingForm(meterId = null, readingId = null) {
    if (!state.meters.length) return openMeterForm();
    state.editingReadingId = readingId;
    const r = readingId ? state.readings.find(x => x.id === readingId) : null;
    showReadingError('');
    $('#reading-title').textContent = r ? 'Изменить показание' : 'Новое показание';
    $('#r-delete').hidden = !r;
    $('#r-meter').innerHTML = state.meters
        .map(m => `<option value="${esc(m.id)}">${esc(m.emoji)} ${esc(m.name)}</option>`).join('');
    $('#r-meter').value = r ? r.meterId : (meterId || state.meters[0].id);
    $('#r-value').value = r ? String(r.value).replace('.', ',') : '';
    $('#r-date').value = r ? r.date : todayISO();
    $('#r-note').value = r ? r.note : '';
    $('#r-reset').checked = r ? r.reset : false;
    updateReadingHint();
    readingSheet().showModal();
    if (!r) $('#r-value').focus();
}

function closeReadingForm() {
    if (readingSheet().open) readingSheet().close();
    state.editingReadingId = null;
}

function submitReading(e) {
    e.preventDefault();
    const meterId = $('#r-meter').value;
    const meter = state.meters.find(x => x.id === meterId);
    const rawValue = $('#r-value').value.trim();
    const value = parseNumber(rawValue);
    const date = $('#r-date').value;
    const reset = $('#r-reset').checked;

    if (!meter) return showReadingError('Выберите счётчик');
    if (rawValue === '' || Number.isNaN(value) || value < 0) return showReadingError('Введите показание (число, не меньше нуля)');
    if (value > 1_000_000_000) return showReadingError('Слишком большое значение');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return showReadingError('Укажите дату');
    if (date > todayISO()) return showReadingError('Дата не может быть в будущем');

    const { prev, next } = neighbours(meterId, date, state.editingReadingId);
    if (!reset && prev && value < prev.value) {
        return showReadingError(`Меньше предыдущего показания (${formatNum(prev.value)} от ${formatDay(prev.date)}). Если счётчик заменили, отметьте «Счётчик заменён»`);
    }
    if (next && !next.reset && value > next.value) {
        return showReadingError(`Больше следующего показания (${formatNum(next.value)} от ${formatDay(next.date)}). Проверьте значение или дату`);
    }

    const fields = { meterId, value, date, note: $('#r-note').value.trim(), reset };
    const existing = state.editingReadingId && state.readings.find(x => x.id === state.editingReadingId);
    if (existing) Object.assign(existing, fields);
    else state.readings.push({ id: uid(), ...fields, createdAt: new Date().toISOString() });

    state.expanded.add(meterId);
    closeReadingForm();
    saveMeterData();
}

function deleteReading() {
    const idx = state.readings.findIndex(x => x.id === state.editingReadingId);
    if (idx < 0) return;
    const [removed] = state.readings.splice(idx, 1);
    closeReadingForm();
    saveMeterData();
    toast('Показание удалено', () => {
        state.readings.splice(Math.min(idx, state.readings.length), 0, removed);
        saveMeterData();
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
    download(`kommunalka-${stamp}.json`, JSON.stringify({ version: 3, readingDay: state.readingDay, types: state.types, payments: state.payments, meters: state.meters, readings: state.readings }, null, 2), 'application/json');
}

function csvCell(v) {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // защита от формул в Excel
    return `"${s.replace(/"/g, '""')}"`;
}

function exportReadingsCSV() {
    const header = ['Счётчик', 'Номер', 'Дата', 'Показание', 'Расход', 'Единица', 'Стоимость (' + CURRENCY + ')', 'Примечание'];
    const rows = [];
    state.meters.forEach(m => {
        readingsWithDelta(m.id).forEach(({ r, delta }) => {
            rows.push([
                m.name, m.number, formatDay(r.date), String(r.value).replace('.', ','),
                delta !== null ? String(delta).replace('.', ',') : '', m.unit,
                delta !== null && m.tariff ? (delta * m.tariff).toFixed(2).replace('.', ',') : '',
                r.reset ? ('Замена счётчика. ' + r.note).trim() : r.note,
            ]);
        });
    });
    if (!rows.length) return toast('Показаний пока нет');
    const csv = '\ufeff' + [header, ...rows].map(r => r.map(csvCell).join(';')).join('\r\n');
    download(`kommunalka-readings-${todayISO()}.csv`, csv, 'text/csv;charset=utf-8');
}

function exportCSV() {
    const header = ['Период', 'Услуга', `Сумма (${CURRENCY})`, 'Статус', 'Дата оплаты', 'Лицевой счёт', 'Примечание'];
    const rows = [...state.payments]
        .sort((a, b) => a.period.localeCompare(b.period))
        .map(p => [
            p.period, typeInfo(p.type).label, p.amount != null ? p.amount.toFixed(2).replace('.', ',') : '',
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
            const parsed = JSON.parse(reader.result);
            const obj = Array.isArray(parsed) ? { payments: parsed } : parsed;
            if (!obj || typeof obj !== 'object') throw new Error('bad format');
            const list = Array.isArray(obj.payments) ? obj.payments : [];
            const metersIn = Array.isArray(obj.meters) ? obj.meters : [];
            const readingsIn = Array.isArray(obj.readings) ? obj.readings : [];
            if (!Array.isArray(obj.payments) && !metersIn.length && !readingsIn.length) throw new Error('bad format');
            if (Array.isArray(obj.types)) mergeTypes(obj.types);
            if (validDay(obj.readingDay)) setReadingDay(obj.readingDay);

            const incoming = list.map(normalize).filter(Boolean);
            const mIn = metersIn.map(normalizeMeter).filter(Boolean);
            const mergedMeters = new Map(state.meters.map(m => [m.id, m]));
            mIn.forEach(m => mergedMeters.set(m.id, m));
            const rIn = readingsIn.map(normalizeReading).filter(r => r && mergedMeters.has(r.meterId));
            if (!incoming.length && !mIn.length && !rIn.length) return toast('В файле нет данных');

            const byId = new Map(state.payments.map(p => [p.id, p]));
            let added = 0;
            incoming.forEach(p => { if (!byId.has(p.id)) added++; byId.set(p.id, p); });
            state.payments = [...byId.values()];

            const rById = new Map(state.readings.map(r => [r.id, r]));
            rIn.forEach(r => rById.set(r.id, r));
            state.meters = [...mergedMeters.values()];
            state.readings = [...rById.values()];
            saveData();
            saveMeterData();
            const extra = mIn.length || rIn.length ? `; счётчиков: ${mIn.length}, показаний: ${rIn.length}` : '';
            toast(`Импортировано счетов: ${incoming.length} (новых: ${added})${extra}`);
        } catch (e) {
            toast('Неверный формат файла');
        }
    };
    reader.readAsText(file);
}

// ---------- Редактор списка услуг ----------
function renderTypeSelect() {
    const select = $('#f-type');
    const current = select.value;
    select.innerHTML = state.types
        .map(t => `<option value="${esc(t.id)}">${esc(t.emoji)} ${esc(t.label)}</option>`).join('');
    if (state.types.some(t => t.id === current)) select.value = current;
}

function refreshTypesUI() {
    renderTypeSelect();
    buildFilterChips();
    renderAll();
}

function renderTypesList() {
    $('#types-list').innerHTML = state.types.map(t => `
        <div class="type-row" data-id="${esc(t.id)}">
            <input type="text" class="type-emoji" data-field="emoji" value="${esc(t.emoji)}" aria-label="Значок услуги">
            <input type="text" class="type-name" data-field="label" value="${esc(t.label)}" maxlength="30" aria-label="Название услуги">
            ${t.id === 'other'
                ? `<span class="type-lock" title="Эту услугу нельзя удалить">🔒</span>`
                : `<button type="button" class="type-del" data-action="delete-type" data-id="${esc(t.id)}" aria-label="Удалить: ${esc(t.label)}">🗑️</button>`}
        </div>`).join('');
}

function openTypes() {
    renderTypesList();
    $('#new-type-emoji').value = '';
    $('#new-type-name').value = '';
    $('#types-sheet').showModal();
}

function closeTypes() {
    if ($('#types-sheet').open) $('#types-sheet').close();
}

function onTypeFieldChange(e) {
    const input = e.target.closest('[data-field]');
    if (!input) return;
    const row = input.closest('.type-row');
    const type = state.types.find(t => t.id === row.dataset.id);
    if (!type) return;
    if (input.dataset.field === 'emoji') {
        type.emoji = firstGrapheme(input.value) || type.emoji;
        input.value = type.emoji;
    } else {
        const name = input.value.trim();
        if (name) type.label = name; else input.value = type.label;
    }
    saveTypes();
    refreshTypesUI();
}

function addType() {
    const name = $('#new-type-name').value.trim();
    if (!name) { $('#new-type-name').focus(); return; }
    const type = { id: 'c_' + uid().replace(/-/g, '').slice(0, 8), label: name.slice(0, 30), emoji: firstGrapheme($('#new-type-emoji').value) || '📄' };
    const other = state.types.findIndex(t => t.id === 'other');
    state.types.splice(other < 0 ? state.types.length : other, 0, type);
    saveTypes();
    renderTypesList();
    $('#new-type-emoji').value = '';
    $('#new-type-name').value = '';
    $('#new-type-name').focus();
    refreshTypesUI();
}

function deleteType(id) {
    const type = state.types.find(t => t.id === id);
    if (!type || id === 'other') return;
    const used = state.payments.filter(p => p.type === id);
    const msg = used.length
        ? `Удалить «${type.label}»? Счета этой услуги (${used.length}) будут перенесены в «Прочее».`
        : `Удалить «${type.label}»?`;
    if (!confirm(msg)) return;
    used.forEach(p => { p.type = 'other'; });
    state.types = state.types.filter(t => t.id !== id);
    saveTypes();
    renderTypesList();
    if (used.length) saveData();
    refreshTypesUI();
}

// ---------- События ----------
function onClick(e) {
    const el = e.target.closest('[data-action], [data-tab], [data-filter], [data-status], [data-preset]');
    if (!el) return;

    if (el.dataset.preset !== undefined) return fillMeterForm(METER_PRESETS[Number(el.dataset.preset)]);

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
        case 'add': return state.tab === 'meters' ? openReadingForm() : openForm();
        case 'edit': return openForm(el.dataset.id);
        case 'pay': return payPayment(el.dataset.id);
        case 'close': return closeForm();
        case 'delete': return deleteCurrent();
        case 'toggle-paid': state.showAllPaid = !state.showAllPaid; return renderPayments();
        case 'manage-types': return openTypes();
        case 'close-types': return closeTypes();
        case 'add-type': return addType();
        case 'delete-type': return deleteType(el.dataset.id);
        case 'export-json': return exportJSON();
        case 'export-csv': return exportCSV();
        case 'export-readings-csv': return exportReadingsCSV();
        case 'goto-meters': return switchTab('meters');
        case 'enable-notify': return enableNotify();
        case 'add-meter': return openMeterForm();
        case 'edit-meter': return openMeterForm(el.dataset.id);
        case 'close-meter': return closeMeterForm();
        case 'delete-meter': return deleteMeter();
        case 'add-reading': return openReadingForm(el.dataset.id);
        case 'edit-reading': return openReadingForm(null, el.dataset.id);
        case 'close-reading': return closeReadingForm();
        case 'delete-reading': return deleteReading();
        case 'toggle-meter':
            if (state.expanded.has(el.dataset.id)) state.expanded.delete(el.dataset.id);
            else state.expanded.add(el.dataset.id);
            return renderMeters();
        case 'import': return $('#import-file').click();
    }
}

function init() {
    loadTypes();
    loadData();
    loadMeters();
    loadReadingDay();

    $('#reading-day').innerHTML = Array.from({ length: 28 }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
    $('#reading-day').value = state.readingDay;
    $('#reading-day').addEventListener('change', e => setReadingDay(Number(e.target.value)));

    renderTypeSelect();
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
    $('#meter-form').addEventListener('submit', submitMeter);
    $('#reading-form').addEventListener('submit', submitReading);
    $('#r-meter').addEventListener('change', updateReadingHint);
    $('#r-date').addEventListener('change', updateReadingHint);
    meterSheet().addEventListener('click', e => { if (e.target === meterSheet()) closeMeterForm(); });
    meterSheet().addEventListener('close', () => { state.editingMeterId = null; });
    readingSheet().addEventListener('click', e => { if (e.target === readingSheet()) closeReadingForm(); });
    readingSheet().addEventListener('close', () => { state.editingReadingId = null; });
    $('#types-list').addEventListener('change', onTypeFieldChange);
    $('#new-type-name').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addType(); } });
    $('#types-sheet').addEventListener('click', e => { if (e.target === $('#types-sheet')) closeTypes(); });
    // клик по подложке закрывает окно
    sheet().addEventListener('click', e => { if (e.target === sheet()) closeForm(); });
    sheet().addEventListener('close', () => { state.editingId = null; });

    renderAll();
    switchTab('payments');
    updateNotifyButton();
    maybeNotify();
    if (!state.storageOk) toast('Хранилище браузера недоступно: данные не сохранятся');

    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
        navigator.serviceWorker.register('sw.js').catch(() => {});
    }
}

document.addEventListener('DOMContentLoaded', init);
