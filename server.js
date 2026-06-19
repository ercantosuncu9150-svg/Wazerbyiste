const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const fs = require('fs');
const TelegramBot = require('node-telegram-bot-api');
const cors = require('cors');

const PORT = 3000;
const BOTS_FILE = './bots.json';
const MESSAGES_FILE = './messages.json';
const CONFIG_FILE = './config.json';

let botClients = {};
let messages = [];
let bots = [];
let config = {
    sendSpeed: 3000,
    activeChats: [],
    isSending: false,
    selectedChats: [],
    selectedBots: [],
    loopMode: false
};

// ==================== EXPRESS ====================
const app = express();
const server = http.createServer(app);
const io = socketIo(server, { cors: { origin: "*" } });

app.use(cors());
app.use(express.json());

// ==================== GÖMÜLÜ HTML ====================
const HTML = `<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Telegram Bot Sender</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, sans-serif;
            background: #0a0a0a;
            color: #fff;
            min-height: 100vh;
            padding: 10px;
        }
        .container {
            max-width: 600px;
            margin: 0 auto;
            background: #1a1a1a;
            border-radius: 12px;
            padding: 15px;
            box-shadow: 0 0 30px rgba(0,0,0,0.8);
        }
        /* Header */
        .header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding-bottom: 15px;
            border-bottom: 1px solid #2a2a2a;
            margin-bottom: 15px;
        }
        .header h1 {
            font-size: 20px;
            color: #0088cc;
            font-weight: 600;
        }
        .status-dot {
            width: 10px;
            height: 10px;
            border-radius: 50%;
            display: inline-block;
            margin-right: 5px;
        }
        .status-dot.online { background: #00ff88; box-shadow: 0 0 10px #00ff88; }
        .status-dot.offline { background: #ff4444; box-shadow: 0 0 10px #ff4444; }
        .status-dot.sending { background: #ffaa00; animation: pulse 0.6s infinite; }
        @keyframes pulse {
            0%, 100% { transform: scale(1); opacity: 1; }
            50% { transform: scale(1.5); opacity: 0.5; }
        }
        .status-text { font-size: 13px; color: #888; }

        /* Card */
        .card {
            background: #121212;
            border-radius: 10px;
            padding: 15px;
            margin-bottom: 12px;
            border: 1px solid #2a2a2a;
        }
        .card-title {
            font-size: 14px;
            font-weight: 600;
            color: #0088cc;
            margin-bottom: 10px;
            display: flex;
            justify-content: space-between;
            align-items: center;
        }
        .card-title .badge {
            background: #2a2a2a;
            padding: 2px 10px;
            border-radius: 12px;
            font-size: 11px;
            color: #888;
        }

        /* Input Group */
        .input-group {
            display: flex;
            gap: 8px;
            margin-bottom: 8px;
        }
        .input-group input {
            flex: 1;
            padding: 8px 12px;
            border: 1px solid #2a2a2a;
            border-radius: 6px;
            background: #0a0a0a;
            color: #fff;
            font-size: 13px;
            min-width: 0;
        }
        .input-group input:focus {
            outline: none;
            border-color: #0088cc;
        }
        .input-group input::placeholder { color: #555; }

        /* Buttons */
        .btn {
            padding: 8px 16px;
            border: none;
            border-radius: 6px;
            font-weight: 600;
            cursor: pointer;
            font-size: 13px;
            transition: all 0.2s;
            white-space: nowrap;
        }
        .btn-primary { background: #0088cc; color: #fff; }
        .btn-primary:hover { background: #0077b3; }
        .btn-danger { background: #cc2233; color: #fff; }
        .btn-danger:hover { background: #b31a2a; }
        .btn-success { background: #00c853; color: #fff; }
        .btn-success:hover { background: #00a844; }
        .btn-warning { background: #ffaa00; color: #000; }
        .btn-warning:hover { background: #e69900; }
        .btn-secondary { background: #2a2a2a; color: #fff; }
        .btn-secondary:hover { background: #3a3a3a; }
        .btn-sm { padding: 4px 10px; font-size: 11px; }
        .btn-block { width: 100%; padding: 12px; font-size: 16px; }
        .btn-start { background: #00c853; color: #fff; }
        .btn-start:hover { background: #00a844; }
        .btn-stop { background: #cc2233; color: #fff; }
        .btn-stop:hover { background: #b31a2a; }

        /* Bot List */
        .bot-list {
            display: flex;
            flex-direction: column;
            gap: 6px;
            max-height: 180px;
            overflow-y: auto;
        }
        .bot-item {
            display: flex;
            justify-content: space-between;
            align-items: center;
            background: #0a0a0a;
            padding: 6px 10px;
            border-radius: 6px;
            border-left: 3px solid #0088cc;
            flex-wrap: wrap;
            gap: 4px;
        }
        .bot-item .name { font-size: 13px; font-weight: 500; }
        .bot-item .token { font-size: 10px; color: #555; }
        .bot-item .status {
            font-size: 10px;
            padding: 2px 8px;
            border-radius: 10px;
        }
        .bot-item .status.running { background: #00c85333; color: #00c853; }
        .bot-item .status.stopped { background: #cc223333; color: #cc2233; }
        .bot-item .actions { display: flex; gap: 4px; flex-wrap: wrap; }

        /* Message Area */
        .msg-area textarea {
            width: 100%;
            min-height: 150px;
            padding: 10px;
            background: #0a0a0a;
            border: 1px solid #2a2a2a;
            border-radius: 6px;
            color: #fff;
            font-size: 13px;
            resize: vertical;
            font-family: inherit;
            line-height: 1.6;
        }
        .msg-area textarea:focus { outline: none; border-color: #0088cc; }
        .msg-actions { display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap; }

        /* Chat Chips */
        .chat-list {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            min-height: 30px;
        }
        .chat-chip {
            background: #1a2a3a;
            padding: 4px 12px;
            border-radius: 14px;
            font-size: 12px;
            cursor: pointer;
            transition: all 0.2s;
            display: flex;
            align-items: center;
            gap: 6px;
            border: 1px solid transparent;
        }
        .chat-chip:hover { background: #2a3a4a; }
        .chat-chip.selected { background: #0088cc; border-color: #0088cc; }
        .chat-chip .remove {
            cursor: pointer;
            color: #888;
            font-size: 14px;
        }
        .chat-chip .remove:hover { color: #ff4444; }

        /* Speed Control */
        .speed-control {
            display: flex;
            align-items: center;
            gap: 12px;
            margin: 8px 0;
        }
        .speed-control input[type="range"] {
            flex: 1;
            -webkit-appearance: none;
            height: 4px;
            background: #2a2a2a;
            border-radius: 2px;
            outline: none;
        }
        .speed-control input[type="range"]::-webkit-slider-thumb {
            -webkit-appearance: none;
            width: 16px;
            height: 16px;
            background: #0088cc;
            border-radius: 50%;
            cursor: pointer;
        }
        .speed-control .speed-value {
            min-width: 60px;
            text-align: center;
            font-size: 14px;
            font-weight: 600;
            color: #0088cc;
        }

        /* Loop Toggle */
        .loop-toggle {
            display: flex;
            align-items: center;
            gap: 10px;
            margin: 8px 0;
            padding: 8px 12px;
            background: #0a0a0a;
            border-radius: 6px;
        }
        .loop-toggle input[type="checkbox"] {
            width: 40px;
            height: 22px;
            -webkit-appearance: none;
            background: #2a2a2a;
            border-radius: 11px;
            position: relative;
            cursor: pointer;
            transition: all 0.3s;
        }
        .loop-toggle input[type="checkbox"]:checked {
            background: #0088cc;
        }
        .loop-toggle input[type="checkbox"]::before {
            content: '';
            position: absolute;
            width: 18px;
            height: 18px;
            background: #fff;
            border-radius: 50%;
            top: 2px;
            left: 2px;
            transition: all 0.3s;
        }
        .loop-toggle input[type="checkbox"]:checked::before {
            left: 20px;
        }
        .loop-toggle .loop-label {
            font-size: 13px;
            color: #888;
        }
        .loop-toggle .loop-label.active { color: #0088cc; }

        /* Log */
        .log-area {
            background: #0a0a0a;
            border-radius: 6px;
            padding: 10px;
            max-height: 120px;
            overflow-y: auto;
            font-family: 'Consolas', monospace;
            font-size: 11px;
            line-height: 1.6;
            margin-top: 8px;
        }
        .log-area .log-success { color: #00c853; }
        .log-area .log-error { color: #ff4444; }
        .log-area .log-info { color: #00bcd4; }
        .log-area .log-warning { color: #ffaa00; }

        /* Scrollbar */
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: #0a0a0a; }
        ::-webkit-scrollbar-thumb { background: #0088cc; border-radius: 2px; }

        /* Responsive */
        @media (max-width: 480px) {
            .container { padding: 10px; }
            .input-group { flex-wrap: wrap; }
            .input-group input { min-width: 100%; }
            .bot-item { flex-direction: column; align-items: stretch; }
            .bot-item .actions { justify-content: flex-end; }
        }
    </style>
</head>
<body>
    <div class="container">
        <!-- HEADER -->
        <div class="header">
            <h1>🤖 Bot Sender</h1>
            <div>
                <span class="status-dot offline" id="statusDot"></span>
                <span class="status-text" id="statusText">Bağlantı yok</span>
            </div>
        </div>

        <!-- BOT TOKENLERİ -->
        <div class="card">
            <div class="card-title">
                Bot Tokenleri
                <span class="badge" id="botCount">0</span>
            </div>
            <div class="input-group">
                <input type="text" id="botTokenInput" placeholder="Bot Token girin...">
                <input type="text" id="botNameInput" placeholder="Ad" style="flex:0.5;">
                <button class="btn btn-primary" onclick="addBot()">Ekle</button>
            </div>
            <div class="bot-list" id="botList">
                <div style="color:#555; text-align:center; padding:15px; font-size:13px;">Henüz bot yok</div>
            </div>
        </div>

        <!-- MESAJLAR -->
        <div class="card">
            <div class="card-title">
                Mesajlar
                <span class="badge" id="msgCount">0</span>
            </div>
            <div class="msg-area">
                <textarea id="messageInput" placeholder="Mesajlarınızı alt alta yazın..."></textarea>
            </div>
            <div class="msg-actions">
                <button class="btn btn-success btn-sm" onclick="saveMessages()">💾 Kaydet</button>
                <button class="btn btn-danger btn-sm" onclick="clearMessages()">🗑️ Temizle</button>
            </div>
        </div>

        <!-- CHAT SEÇİMİ -->
        <div class="card">
            <div class="card-title">
                Chat Seçimi
                <span class="badge" id="chatCount">0</span>
            </div>
            <div class="input-group">
                <input type="text" id="chatIdInput" placeholder="Chat ID girin...">
                <button class="btn btn-primary" onclick="addChat()">Ekle</button>
            </div>
            <div class="chat-list" id="chatList">
                <div style="color:#555; font-size:13px;">Henüz chat yok</div>
            </div>
        </div>

        <!-- HIZ AYARI -->
        <div class="card">
            <div class="card-title">⚡ Hız Ayarları</div>
            <div class="speed-control">
                <span style="font-size:12px; color:#888;">Yavaş</span>
                <input type="range" id="speedRange" min="500" max="10000" step="100" value="3000">
                <span style="font-size:12px; color:#888;">Hızlı</span>
                <span class="speed-value" id="speedDisplay">3000ms</span>
            </div>
            <div class="loop-toggle">
                <input type="checkbox" id="loopToggle">
                <span class="loop-label" id="loopLabel">🔁 Sonsuz Döngü</span>
            </div>
        </div>

        <!-- KONTROL -->
        <div class="card">
            <div class="card-title">🎮 Kontrol</div>
            <div style="display:flex; gap:8px;">
                <button class="btn btn-start btn-block" id="startBtn" onclick="startSending()">▶ BAŞLAT</button>
                <button class="btn btn-stop btn-block" id="stopBtn" style="display:none;" onclick="stopSending()">⏹ DURDUR</button>
            </div>
            <div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap;">
                <button class="btn btn-secondary btn-sm" onclick="clearLog()">🧹 Log Temizle</button>
                <span id="loopStatus" style="font-size:12px; color:#555; align-self:center;"></span>
            </div>
        </div>

        <!-- LOG -->
        <div class="card">
            <div class="card-title">📋 Log</div>
            <div class="log-area" id="logArea">
                <div class="log-info">🔄 Sistem başlatıldı...</div>
            </div>
        </div>
    </div>

    <script src="/socket.io/socket.io.js"></script>
    <script>
        const socket = io();
        let selectedChats = [];
        let isLooping = false;

        // ==================== SOCKET EVENTS ====================
        socket.on('connect', () => {
            addLog('Bağlantı kuruldu', 'success');
            updateStatus('online');
        });
        socket.on('disconnect', () => {
            addLog('Bağlantı kesildi', 'error');
            updateStatus('offline');
        });
        socket.on('messages', (msgs) => {
            if (msgs && msgs.length > 0) {
                document.getElementById('messageInput').value = msgs.map(m => m.text).join('\\n');
                document.getElementById('msgCount').textContent = msgs.length;
            }
        });
        socket.on('messagesCleared', () => {
            document.getElementById('messageInput').value = '';
            document.getElementById('msgCount').textContent = '0';
            addLog('🗑️ Mesajlar temizlendi', 'warning');
        });
        socket.on('bots', (list) => {
            renderBots(list);
            document.getElementById('botCount').textContent = list.length;
        });
        socket.on('botAdded', (bot) => {
            addLog('✅ Bot eklendi: ' + bot.name, 'success');
        });
        socket.on('botRemoved', () => {
            addLog('🗑️ Bot silindi', 'warning');
        });
        socket.on('botToggled', (data) => {
            addLog('🔄 Bot: ' + (data.status ? 'Başlatıldı' : 'Durduruldu'), 'info');
        });
        socket.on('chats', (chats) => {
            renderChats(chats);
            document.getElementById('chatCount').textContent = chats.length;
        });
        socket.on('chatAdded', (chat) => {
            addLog('✅ Chat eklendi: ' + chat.id, 'success');
        });
        socket.on('chatRemoved', (id) => {
            addLog('🗑️ Chat silindi: ' + id, 'warning');
        });
        socket.on('sendingStarted', () => {
            document.getElementById('startBtn').style.display = 'none';
            document.getElementById('stopBtn').style.display = 'block';
            updateStatus('sending');
            addLog('🚀 Gönderim başladı...', 'info');
        });
        socket.on('sendProgress', (data) => {
            addLog('📤 ' + data.target + ' → ' + data.current + '/' + data.total, 'info');
        });
        socket.on('messageSent', (data) => {
            addLog('✅ ' + data.target + ' → ' + data.message.substring(0,25) + '...', 'success');
        });
        socket.on('sendError', (data) => {
            addLog('❌ ' + data.target + ' → ' + data.error, 'error');
        });
        socket.on('sendingComplete', (data) => {
            document.getElementById('startBtn').style.display = 'block';
            document.getElementById('stopBtn').style.display = 'none';
            updateStatus('online');
            addLog('✅ Döngü tamamlandı! Başarılı: ' + data.total, 'success');
            if (isLooping) {
                addLog('🔄 Sonsuz döngü devam ediyor...', 'warning');
                setTimeout(() => {
                    if (isLooping) startSending();
                }, 2000);
            }
        });
        socket.on('sendingStopped', () => {
            isLooping = false;
            document.getElementById('loopToggle').checked = false;
            document.getElementById('loopLabel').textContent = '🔁 Sonsuz Döngü';
            document.getElementById('loopStatus').textContent = '';
            document.getElementById('startBtn').style.display = 'block';
            document.getElementById('stopBtn').style.display = 'none';
            updateStatus('online');
            addLog('⏹️ Gönderim durduruldu', 'warning');
        });
        socket.on('logCleared', () => {
            document.getElementById('logArea').innerHTML = '';
            addLog('🧹 Log temizlendi', 'info');
        });
        socket.on('error', (err) => {
            addLog('❌ ' + err, 'error');
        });
        socket.on('loopStatus', (status) => {
            document.getElementById('loopStatus').textContent = status ? '🔄 Döngü aktif' : '';
        });

        // ==================== FUNCTIONS ====================
        function addBot() {
            const token = document.getElementById('botTokenInput').value.trim();
            const name = document.getElementById('botNameInput').value.trim();
            if (!token) { alert('Token girin!'); return; }
            socket.emit('addBot', { token, name });
            document.getElementById('botTokenInput').value = '';
            document.getElementById('botNameInput').value = '';
        }

        function removeBot(id) {
            if (confirm('Botu sil?')) socket.emit('removeBot', id);
        }

        function toggleBot(id) {
            socket.emit('toggleBot', id);
        }

        function renderBots(list) {
            const el = document.getElementById('botList');
            if (!list || list.length === 0) {
                el.innerHTML = '<div style="color:#555; text-align:center; padding:15px; font-size:13px;">Henüz bot yok</div>';
                return;
            }
            el.innerHTML = list.map(b => 
                '<div class="bot-item">' +
                    '<div>' +
                        '<span class="name">' + (b.name || b.username) + '</span>' +
                        '<span class="token"> ' + b.id + '</span>' +
                        '<span class="status ' + (b.isRunning ? 'running' : 'stopped') + '">' +
                            (b.isRunning ? '● Çalışıyor' : '● Durduruldu') +
                        '</span>' +
                    '</div>' +
                    '<div class="actions">' +
                        '<button class="btn ' + (b.isRunning ? 'btn-warning' : 'btn-success') + ' btn-sm" onclick="toggleBot(\\'' + b.id + '\\')">' +
                            (b.isRunning ? '⏸' : '▶') +
                        '</button>' +
                        '<button class="btn btn-danger btn-sm" onclick="removeBot(\\'' + b.id + '\\')">✕</button>' +
                    '</div>' +
                '</div>'
            ).join('');
        }

        function saveMessages() {
            const text = document.getElementById('messageInput').value;
            if (!text.trim()) { alert('Mesaj girin!'); return; }
            socket.emit('addMessages', { texts: text });
            addLog('💾 Mesajlar kaydedildi', 'success');
        }

        function clearMessages() {
            if (confirm('Tüm mesajlar silinsin?')) socket.emit('clearMessages');
        }

        function addChat() {
            const id = document.getElementById('chatIdInput').value.trim();
            if (!id) { alert('Chat ID girin!'); return; }
            socket.emit('addChat', { chatId: id });
            document.getElementById('chatIdInput').value = '';
        }

        function removeChat(id) {
            if (confirm('Chat silinsin?')) socket.emit('removeChat', id);
        }

        function toggleChat(id) {
            const idx = selectedChats.indexOf(id);
            if (idx > -1) selectedChats.splice(idx, 1);
            else selectedChats.push(id);
            socket.emit('selectChats', selectedChats);
            updateChatUI();
        }

        function renderChats(chats) {
            const el = document.getElementById('chatList');
            if (!chats || chats.length === 0) {
                el.innerHTML = '<div style="color:#555; font-size:13px;">Henüz chat yok</div>';
                return;
            }
            el.innerHTML = chats.map(c => 
                '<div class="chat-chip ' + (selectedChats.includes(c.id) ? 'selected' : '') + '" onclick="toggleChat(\\'' + c.id + '\\')">' +
                    c.name +
                    '<span class="remove" onclick="event.stopPropagation(); removeChat(\\'' + c.id + '\\')">✕</span>' +
                '</div>'
            ).join('');
        }

        function updateChatUI() {
            document.querySelectorAll('.chat-chip').forEach(chip => {
                const id = chip.textContent.replace('✕', '').trim();
                chip.classList.toggle('selected', selectedChats.includes(id));
            });
        }

        function startSending() {
            if (selectedChats.length === 0) {
                alert('En az bir chat seçin!');
                return;
            }
            // Aktif botları al
            const botIds = [];
            document.querySelectorAll('.bot-item').forEach(item => {
                const status = item.querySelector('.status');
                if (status && status.classList.contains('running')) {
                    const id = item.querySelector('.token').textContent.trim();
                    if (id) botIds.push(id);
                }
            });
            if (botIds.length === 0) {
                alert('En az bir aktif bot seçin!');
                return;
            }
            isLooping = document.getElementById('loopToggle').checked;
            const speed = parseInt(document.getElementById('speedRange').value);
            socket.emit('startSending', {
                chatIds: selectedChats,
                botIds: botIds,
                speed: speed,
                loop: isLooping
            });
            if (isLooping) {
                document.getElementById('loopLabel').textContent = '🔁 Sonsuz Döngü 🟢 Aktif';
                document.getElementById('loopStatus').textContent = '🔄 Döngü aktif';
            }
        }

        function stopSending() {
            isLooping = false;
            document.getElementById('loopToggle').checked = false;
            document.getElementById('loopLabel').textContent = '🔁 Sonsuz Döngü';
            document.getElementById('loopStatus').textContent = '';
            socket.emit('stopSending');
        }

        function clearLog() {
            socket.emit('clearLog');
        }

        // Speed slider
        document.getElementById('speedRange').addEventListener('input', function() {
            document.getElementById('speedDisplay').textContent = this.value + 'ms';
        });

        // Loop toggle
        document.getElementById('loopToggle').addEventListener('change', function() {
            document.getElementById('loopLabel').textContent = this.checked ? '🔁 Sonsuz Döngü 🟢 Aktif' : '🔁 Sonsuz Döngü';
            document.getElementById('loopStatus').textContent = this.checked ? '🔄 Döngü aktif' : '';
        });

        function updateStatus(status) {
            const dot = document.getElementById('statusDot');
            const text = document.getElementById('statusText');
            dot.className = 'status-dot';
            if (status === 'online') { dot.classList.add('online'); text.textContent = 'Çevrimiçi'; }
            else if (status === 'offline') { dot.classList.add('offline'); text.textContent = 'Bağlantı yok'; }
            else if (status === 'sending') { dot.classList.add('sending'); text.textContent = 'Gönderiyor...'; }
        }

        function addLog(msg, type = 'info') {
            const el = document.getElementById('logArea');
            const colors = { success: 'log-success', error: 'log-error', info: 'log-info', warning: 'log-warning' };
            const time = new Date().toLocaleTimeString();
            const div = document.createElement('div');
            div.className = colors[type] || 'log-info';
            div.textContent = '[' + time + '] ' + msg;
            el.appendChild(div);
            el.scrollTop = el.scrollHeight;
            while (el.children.length > 100) el.removeChild(el.firstChild);
        }

        addLog('🚀 Bot Sender başlatıldı', 'info');
        addLog('💡 Bot ekleyip mesajları yazın', 'info');
    </script>
</body>
</html>`;

// ==================== ANA SAYFA ====================
app.get('/', (req, res) => res.send(HTML));

// ==================== DOSYA İŞLEMLERİ ====================
function loadJSON(file, def) {
    try {
        if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (e) {}
    return def;
}
function saveJSON(file, data) {
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
}

function loadConfig() {
    config = loadJSON(CONFIG_FILE, config);
    return config;
}
function saveConfig() { saveJSON(CONFIG_FILE, config); }
function loadMessages() { messages = loadJSON(MESSAGES_FILE, []); return messages; }
function saveMessages() { saveJSON(MESSAGES_FILE, messages); }
function loadBots() { bots = loadJSON(BOTS_FILE, []); return bots; }
function saveBots() { saveJSON(BOTS_FILE, bots); }

// ==================== BOT YÖNETİMİ ====================
function startBot(token, botId) {
    try {
        if (botClients[botId]) { botClients[botId].stopPolling(); delete botClients[botId]; }
        const bot = new TelegramBot(token, { polling: true });
        botClients[botId] = bot;
        return bot;
    } catch (e) { return null; }
}
function stopBot(botId) {
    if (botClients[botId]) {
        botClients[botId].stopPolling();
        delete botClients[botId];
        return true;
    }
    return false;
}

// ==================== SOCKET.IO ====================
io.on('connection', (socket) => {
    console.log('🔌 Bağlantı:', socket.id);
    socket.emit('messages', messages);
    socket.emit('bots', bots);
    socket.emit('chats', config.activeChats);

    // Bot
    socket.on('addBot', (data) => {
        const { token, name } = data;
        if (!token) { socket.emit('error', 'Token gerekli'); return; }
        const testBot = new TelegramBot(token, { polling: false });
        testBot.getMe().then((info) => {
            const botData = {
                id: token.substring(0, 10) + '...',
                token: token,
                name: name || info.username,
                username: info.username,
                isRunning: true,
                added: new Date().toISOString()
            };
            if (bots.find(b => b.token === token)) {
                socket.emit('error', 'Bot zaten var');
                return;
            }
            bots.push(botData);
            saveBots();
            startBot(token, botData.id);
            socket.emit('bots', bots);
            socket.emit('botAdded', botData);
        }).catch(() => socket.emit('error', 'Geçersiz token'));
    });

    socket.on('removeBot', (id) => {
        stopBot(id);
        bots = bots.filter(b => b.id !== id);
        saveBots();
        socket.emit('bots', bots);
        socket.emit('botRemoved', id);
    });

    socket.on('toggleBot', (id) => {
        const bot = bots.find(b => b.id === id);
        if (!bot) return;
        if (bot.isRunning) {
            stopBot(id);
            bot.isRunning = false;
        } else {
            const b = startBot(bot.token, id);
            if (b) bot.isRunning = true;
        }
        saveBots();
        socket.emit('bots', bots);
        socket.emit('botToggled', { id, status: bot.isRunning });
    });

    // Mesaj
    socket.on('addMessages', (data) => {
        const texts = data.texts.split('\n').filter(t => t.trim());
        if (texts.length === 0) { socket.emit('error', 'Mesaj girin'); return; }
        texts.forEach(t => messages.push({ id: messages.length + 1, text: t.trim(), date: new Date().toISOString() }));
        saveMessages();
        socket.emit('messages', messages);
    });

    socket.on('clearMessages', () => {
        messages = [];
        saveMessages();
        socket.emit('messages', messages);
        socket.emit('messagesCleared');
    });

    // Chat
    socket.on('addChat', (data) => {
        const { chatId } = data;
        if (!chatId) { socket.emit('error', 'Chat ID gerekli'); return; }
        if (config.activeChats.find(c => c.id === chatId)) {
            socket.emit('error', 'Chat zaten var');
            return;
        }
        config.activeChats.push({ id: chatId, name: chatId, added: new Date().toISOString() });
        saveConfig();
        socket.emit('chats', config.activeChats);
        socket.emit('chatAdded', { id: chatId });
    });

    socket.on('removeChat', (id) => {
        config.activeChats = config.activeChats.filter(c => c.id !== id);
        saveConfig();
        socket.emit('chats', config.activeChats);
        socket.emit('chatRemoved', id);
    });

    socket.on('selectChats', (ids) => {
        config.selectedChats = ids;
        saveConfig();
    });

    // Gönderim
    let isSending = false;

    socket.on('startSending', async (data) => {
        if (isSending) { socket.emit('error', 'Zaten gönderiyor'); return; }
        const { chatIds, botIds, speed, loop } = data;
        if (!chatIds || chatIds.length === 0) { socket.emit('error', 'Chat seçin'); return; }
        if (messages.length === 0) { socket.emit('error', 'Mesaj yok'); return; }

        // Aktif botları al
        const activeBots = bots.filter(b => botIds.includes(b.id) && b.isRunning && botClients[b.id]);
        if (activeBots.length === 0) { socket.emit('error', 'Aktif bot yok'); return; }

        isSending = true;
        config.isSending = true;
        const sendSpeed = speed || 3000;
        let totalSent = 0;

        socket.emit('sendingStarted');
        socket.emit('status', { isSending: true });

        try {
            do {
                for (const bot of activeBots) {
                    const client = botClients[bot.id];
                    if (!client) continue;
                    
                    for (let i = 0; i < messages.length; i++) {
                        if (!isSending) break;
                        const msg = messages[i];
                        const targetLabel = '🤖 ' + bot.name;
                        
                        socket.emit('sendProgress', { current: i + 1, total: messages.length, target: targetLabel });
                        
                        try {
                            for (const chatId of chatIds) {
                                await client.sendMessage(chatId, msg.text);
                                totalSent++;
                                socket.emit('messageSent', {
                                    chatId: chatId,
                                    message: msg.text,
                                    target: targetLabel,
                                    index: i + 1
                                });
                            }
                            await new Promise(r => setTimeout(r, sendSpeed));
                        } catch (error) {
                            socket.emit('sendError', {
                                index: i + 1,
                                message: msg.text,
                                error: error.message,
                                target: targetLabel
                            });
                        }
                    }
                }
                
                if (loop && isSending) {
                    socket.emit('sendingComplete', { total: totalSent, loop: true });
                    await new Promise(r => setTimeout(r, 2000));
                } else {
                    break;
                }
            } while (loop && isSending);

            socket.emit('sendingComplete', { total: totalSent, loop: false });
        } catch (error) {
            socket.emit('error', error.message);
        } finally {
            isSending = false;
            config.isSending = false;
            socket.emit('status', { isSending: false });
            if (!loop) {
                socket.emit('sendingStopped');
                document.getElementById('startBtn').style.display = 'block';
                document.getElementById('stopBtn').style.display = 'none';
            }
        }
    });

    socket.on('stopSending', () => {
        isSending = false;
        config.isSending = false;
        socket.emit('sendingStopped');
        socket.emit('status', { isSending: false });
    });

    socket.on('clearLog', () => {
        socket.emit('logCleared');
    });

    socket.on('disconnect', () => {
        console.log('🔌 Bağlantı koptu:', socket.id);
    });
});

// ==================== BAŞLAT ====================
loadConfig();
loadMessages();
loadBots();

// Botları başlat
bots.forEach(b => {
    if (b.isRunning !== false) {
        const started = startBot(b.token, b.id);
        b.isRunning = !!started;
    }
});
saveBots();

server.listen(PORT, () => {
    console.log('\n🚀 BOT SENDER PANEL BAŞLATILDI!');
    console.log('📍 http://localhost:' + PORT);
    console.log('🤖 Botlar: ' + bots.length);
    console.log('📝 Mesajlar: ' + messages.length);
    console.log('═'.repeat(40));
});