// --- Конфигурация ---
const UTILITY_TYPES = [
    { id: 'water', label: 'Вода', icon: 'fa-droplet', emoji: '💧' },
    { id: 'gas', label: 'Газ', icon: 'fa-fire', emoji: '🔥' },
    { id: 'electricity', label: 'Электричество', icon: 'fa-bolt', emoji: '⚡' },
    { id: 'heating', label: 'Отопление', icon: 'fa-temperature-high', emoji: '🌡️' },
    { id: 'trash', label: 'Вывоз мусора', icon: 'fa-trash', emoji: '🗑️' },
    { id: 'internet', label: 'Интернет', icon: 'fa-wifi', emoji: '📶' },
    { id: 'other', label: 'Прочее', icon: 'fa-file', emoji: '📄' },
];

let payments = [];

// --- Инициализация ---
document.addEventListener('DOMContentLoaded', () => {
    loadData();
    populateAddSelect();
    buildFilterChips();
    setDefaultPeriod();
    
    // По умолчанию открываем вкладку "Счета"
    switchTab('payments');
});

// --- Работа с данными ---
function loadData() {
    const raw = localStorage.getItem('kommunalka_payments');
    if (raw) {
        try { payments = JSON.parse(raw); } catch (e) { payments = []; }
    }
    renderPayments();
    renderHistory();
    renderStats();
}

function saveData() {
    localStorage.setItem('kommunalka_payments', JSON.stringify(payments));
    renderPayments();
    renderHistory();
    renderStats();
}

function typeInfo(typeId) {
    return UTILITY_TYPES.find(t => t.id === typeId) || UTILITY_TYPES[6];
}

function setDefaultPeriod() {
    const d = new Date();
    const period = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    document.getElementById('add-period').value = period;
}

function populateAddSelect() {
    const select = document.getElementById('add-type');
    select.innerHTML = UTILITY_TYPES.map(t => 
        `<option value="${t.id}">${t.emoji} ${t.label}</option>`
    ).join('');
}

function buildFilterChips() {
    const container = document.getElementById('filter-chips');
    let html = `<div class="chip active" onclick="setFilter('all', this)">Все</div>`;
    UTILITY_TYPES.forEach(t => {
        html += `<div class="chip" onclick="setFilter('${t.id}', this)">${t.emoji} ${t.label}</div>`;
    });
    container.innerHTML = html;
}

// --- Рендер экрана Счета ---
function renderPayments() {
    const list = document.getElementById('payments-list');
    if (payments.length === 0) {
        list.innerHTML = `<div style="text-align:center; padding: 40px; color:#8e8e93;">
            <div style="font-size:40px; margin-bottom:10px;">📄</div>
            <div style="font-size:18px; font-weight:600; color:#1c1c1e;">Счетов пока нет</div>
            <div>Нажмите + чтобы добавить</div>
        </div>`;
        return;
    }

    // Сортируем от новых к старым
    const sorted = [...payments].sort((a, b) => new Date(b.date) - new Date(a.date));
    
    const unpaid = sorted.filter(p => !p.isPaid);
    const paid = sorted.filter(p => p.isPaid);

    let html = '';
    if (unpaid.length) {
        html += `<div style="font-size:12px; font-weight:600; color:#8e8e93; margin-bottom:8px; text-transform:uppercase;">К оплате</div>`;
        html += unpaid.map(p => renderCard(p)).join('');
    }
    if (paid.length) {
        html += `<div style="font-size:12px; font-weight:600; color:#8e8e93; margin:16px 0 8px; text-transform:uppercase;">Оплачено</div>`;
        html += paid.map(p => renderCard(p)).join('');
    }
    list.innerHTML = html;
}

function renderCard(p) {
    const t = typeInfo(p.type);
    return `
        <div class="card">
            <div class="card-icon">${t.emoji}</div>
            <div class="card-info">
                <div class="card-title">${t.label}</div>
                <div class="card-sub">Период: ${p.period}</div>
                ${p.account ? `<div class="card-sub">Л/с: ${p.account}</div>` : ''}
            </div>
            <div class="card-right">
                <div class="card-amount">${Number(p.amount).toFixed(2)} MDL</div>
                ${p.isPaid 
                    ? `<div class="badge-paid">✓ Оплачено</div>` 
                    : `<button class="btn-pay" onclick="payPayment('${p.id}')">Оплатить</button>`
                }
            </div>
        </div>
    `;
}

function payPayment(id) {
    const p = payments.find(x => x.id === id);
    if (p) {
        p.isPaid = true;
        p.date = new Date().toISOString();
        saveData();
    }
}

// --- Рендер экрана История ---
let currentFilter = 'all';
function setFilter(type, el) {
    currentFilter = type;
    document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
    el.classList.add('active');
    renderHistory();
}

function renderHistory() {
    const query = document.getElementById('search-input').value.toLowerCase();
    const onlyPaid = document.getElementById('filter-paid').checked;

    let filtered = payments.filter(p => {
        if (currentFilter !== 'all' && p.type !== currentFilter) return false;
        if (onlyPaid && !p.isPaid) return false;
        if (query) {
            const t = typeInfo(p.type);
            if (!t.label.toLowerCase().includes(query) && 
                !p.period.includes(query) && 
                !String(p.amount).includes(query)) return false;
        }
        return true;
    });

    filtered.sort((a, b) => new Date(b.date) - new Date(a.date));

    const container = document.getElementById('history-list');
    if (filtered.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding: 40px; color:#8e8e93;">
            <div style="font-size:40px; margin-bottom:10px;">🔍</div>
            <div>Ничего не найдено</div>
        </div>`;
        return;
    }

    container.innerHTML = filtered.map(p => {
        const t = typeInfo(p.type);
        const dateStr = new Date(p.date).toLocaleDateString('ru-RU');
        return `
            <div class="card">
                <div class="card-icon">${t.emoji}</div>
                <div class="card-info">
                    <div class="card-title">${t.label}</div>
                    <div class="card-sub">Период: ${p.period}</div>
                    <div class="card-sub">${dateStr}</div>
                </div>
                <div class="card-right">
                    <div class="card-amount">${Number(p.amount).toFixed(2)} MDL</div>
                    <div style="color: ${p.isPaid ? '#34c759' : '#ff9500'};">${p.isPaid ? '✓' : '⏱'}</div>
                </div>
            </div>
        `;
    }).join('');
}

// --- Рендер экрана Статистика ---
function renderStats() {
    const paid = payments.filter(p => p.isPaid).reduce((sum, p) => sum + Number(p.amount), 0);
    const debt = payments.filter(p => !p.isPaid).reduce((sum, p) => sum + Number(p.amount), 0);

    document.getElementById('stat-paid').textContent = paid.toFixed(2) + ' MDL';
    document.getElementById('stat-debt').textContent = debt.toFixed(2) + ' MDL';

    // График по месяцам
    const monthly = {};
    payments.forEach(p => {
        monthly[p.period] = (monthly[p.period] || 0) + Number(p.amount);
    });

    const sortedMonths = Object.keys(monthly).sort().slice(-6);
    const maxVal = Math.max(...sortedMonths.map(m => monthly[m]), 1);

    const chart = document.getElementById('chart');
    if (sortedMonths.length === 0) {
        chart.innerHTML = `<div style="color:#8e8e93; margin:auto;">Нет данных</div>`;
        return;
    }

    chart.innerHTML = sortedMonths.map(m => {
        const h = (monthly[m] / maxVal) * 150; // 150px макс высота
        return `
            <div class="bar-col">
                <div class="bar" style="height: ${h}px;"></div>
                <div class="bar-label">${m.slice(5)}</div>
            </div>
        `;
    }).join('');
}

// --- Переключение вкладок ---
function switchTab(tabName) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    
    document.getElementById(`screen-${tabName}`).classList.add('active');
    
    // Подсвечиваем кнопку
    const btns = document.querySelectorAll('.nav-btn');
    if (tabName === 'payments') btns[0].classList.add('active');
    if (tabName === 'history') btns[1].classList.add('active');
    if (tabName === 'stats') btns[2].classList.add('active');
}

// --- Модальное окно ---
function openAddModal() {
    document.getElementById('add-modal').classList.remove('hidden');
    setDefaultPeriod();
}

function closeAddModal() {
    document.getElementById('add-modal').classList.add('hidden');
    // Очищаем поля
    document.getElementById('add-amount').value = '';
    document.getElementById('add-account').value = '';
    document.getElementById('add-note').value = '';
    document.getElementById('add-paid').checked = false;
}

function savePayment() {
    const type = document.getElementById('add-type').value;
    const amount = parseFloat(document.getElementById('add-amount').value);
    const period = document.getElementById('add-period').value;
    const account = document.getElementById('add-account').value;
    const note = document.getElementById('add-note').value;
    const isPaid = document.getElementById('add-paid').checked;

    if (!amount || isNaN(amount)) {
        alert('Введите корректную сумму');
        return;
    }

    const newPayment = {
        id: Date.now().toString(),
        type,
        amount,
        period,
        account,
        note,
        isPaid,
        date: new Date().toISOString()
    };

    payments.push(newPayment);
    saveData();
    closeAddModal();
}
