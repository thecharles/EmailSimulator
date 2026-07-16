let selectedEmailId = null;
let pollingInterval = null;

// New-message notification tracking
let emailSeenIds = new Set();
let emailInitialized = false;
let audioCtx = null;

document.addEventListener('DOMContentLoaded', function () {
    initResizer();
    loadEmails();
    startPolling();

    // Browsers gate audio until a user gesture — resume the context on any click.
    document.addEventListener('click', () => {
        if (audioCtx && audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
    });
});

function startPolling() {
    pollingInterval = setInterval(() => {
        loadEmails();
    }, 3000);
}

async function loadEmails() {
    try {
        const response = await fetch('/api/email/list');
        const emails = await response.json();
        detectNewEmails(emails);
        renderEmailList(emails);
    } catch (error) {
        console.error('Erro ao carregar emails:', error);
    }
}

function renderEmailList(emails) {
    const container = document.getElementById('email-list');

    if (!emails || emails.length === 0) {
        container.innerHTML = `
            <div class="p-4 text-gray-500 text-center text-sm">
                Nenhum email ainda
            </div>
        `;
        return;
    }

    container.innerHTML = emails.map(email => `
        <div class="email-item p-3 border-b border-gray-100 cursor-pointer hover:bg-gray-50 transition-colors ${selectedEmailId === email.id ? 'bg-emerald-50 border-l-4 border-l-emerald-600' : ''}"
             onclick="selectEmail('${email.id}')">
            <div class="flex justify-between items-baseline gap-2">
                <div class="font-medium text-gray-800 text-sm truncate">${escapeHtml(email.from)}</div>
                <div class="text-xs text-gray-400 whitespace-nowrap">${formatDateTime(email.receivedAt)}</div>
            </div>
            <div class="text-sm text-gray-600 truncate">${escapeHtml(email.subject) || '(sem assunto)'}</div>
        </div>
    `).join('');
}

async function selectEmail(id) {
    selectedEmailId = id;
    // Re-highlight the selected row without waiting for the next poll.
    await loadEmails();

    try {
        const response = await fetch(`/api/email/${id}`);
        if (!response.ok) {
            return;
        }
        const email = await response.json();
        renderEmail(email);
    } catch (error) {
        console.error('Erro ao carregar email:', error);
    }
}

function renderEmail(email) {
    const viewer = document.getElementById('email-viewer');
    viewer.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'p-4 border-b border-gray-200 bg-white text-sm space-y-1';
    const ccRow = email.cc
        ? `<div><span class="text-gray-500">Cc:</span> ${escapeHtml(email.cc)}</div>`
        : '';
    header.innerHTML = `
        <div class="text-base font-semibold text-gray-800">${escapeHtml(email.subject) || '(sem assunto)'}</div>
        <div><span class="text-gray-500">De:</span> ${escapeHtml(email.from)}</div>
        <div><span class="text-gray-500">Para:</span> ${escapeHtml(email.to)}</div>
        ${ccRow}
        <div class="text-xs text-gray-400">${formatDate(email.receivedAt)}</div>
    `;

    // Render the email HTML inside a sandboxed iframe so its own styles/scripts
    // stay isolated from the simulator page.
    const frame = document.createElement('iframe');
    frame.className = 'w-full flex-1 border-0 bg-white';
    frame.setAttribute('sandbox', '');
    frame.srcdoc = email.bodyHtml;

    viewer.appendChild(header);
    viewer.appendChild(frame);
}

async function clearEmails() {
    if (!confirm('Remover todos os emails?')) {
        return;
    }

    try {
        const response = await fetch('/api/email/clear', { method: 'DELETE' });
        if (!response.ok) {
            alert('Erro ao limpar emails');
            return;
        }

        // Reset selection, viewer and new-email tracking so the list starts fresh.
        selectedEmailId = null;
        emailSeenIds = new Set();
        emailInitialized = false;

        const viewer = document.getElementById('email-viewer');
        viewer.innerHTML = `
            <div class="flex items-center justify-center h-full text-gray-400">
                <p>Selecione um email para ver o conteúdo</p>
            </div>
        `;

        await loadEmails();
    } catch (error) {
        console.error('Erro ao limpar emails:', error);
        alert('Erro ao limpar emails');
    }
}

// ---------------------------------------------------------------------------
// New-message notifications (sound)
// ---------------------------------------------------------------------------

function detectNewEmails(emails) {
    if (!emailInitialized) {
        emails.forEach(e => emailSeenIds.add(e.id));
        emailInitialized = true;
        return;
    }

    let hasNew = false;
    emails.forEach(e => {
        if (!emailSeenIds.has(e.id)) {
            emailSeenIds.add(e.id);
            hasNew = true;
        }
    });

    if (hasNew) {
        playNotification();
    }
}

// Short chime synthesized via the Web Audio API (no asset file needed).
function playNotification() {
    try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        audioCtx = audioCtx || new Ctx();
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }

        // Two-note motif.
        const notes = [659.25, 880.0];
        notes.forEach((freq, i) => {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq;
            osc.connect(gain);
            gain.connect(audioCtx.destination);

            const start = audioCtx.currentTime + i * 0.16;
            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.15);
            osc.start(start);
            osc.stop(start + 0.16);
        });
    } catch (error) {
        console.error('Erro ao tocar som:', error);
    }
}

// ---------------------------------------------------------------------------
// Resizable panels (persisted to localStorage)
// ---------------------------------------------------------------------------

const ROW_KEY = 'emailsim.emailListPx';

function initResizer() {
    const emailList = document.getElementById('email-list');
    const rowGutter = document.getElementById('row-gutter');

    if (!emailList || !rowGutter) {
        return;
    }

    // Restore saved size.
    const savedRow = localStorage.getItem(ROW_KEY);
    if (savedRow) {
        emailList.style.flex = `0 0 ${savedRow}px`;
    }

    let dragging = false;

    function setIframePointerEvents(disabled) {
        document.querySelectorAll('iframe').forEach(f => {
            f.style.pointerEvents = disabled ? 'none' : '';
        });
    }

    rowGutter.addEventListener('mousedown', (e) => {
        e.preventDefault();
        dragging = true;
        document.body.style.cursor = 'row-resize';
        document.body.style.userSelect = 'none';
        // Prevent the email iframe from swallowing mouse events mid-drag.
        setIframePointerEvents(true);
    });

    document.addEventListener('mousemove', (e) => {
        if (!dragging) return;

        const listRect = emailList.getBoundingClientRect();
        const panelH = emailList.parentElement.getBoundingClientRect().height;
        let h = e.clientY - listRect.top;
        h = Math.min(panelH - 150, Math.max(60, h));
        emailList.style.flex = `0 0 ${h}px`;
    });

    document.addEventListener('mouseup', () => {
        if (!dragging) return;

        const h = Math.round(emailList.getBoundingClientRect().height);
        localStorage.setItem(ROW_KEY, h);

        dragging = false;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        setIframePointerEvents(false);
    });
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------

function formatDate(dateString) {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now - date;
    const oneDay = 24 * 60 * 60 * 1000;

    if (diff < oneDay && date.getDate() === now.getDate()) {
        return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    } else {
        return date.toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
        });
    }
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Date + time, 12-hour with AM/PM (e.g. "Jul 1, 7:45 PM").
function formatDateTime(dateString) {
    const date = new Date(dateString);
    return date.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit'
    });
}
