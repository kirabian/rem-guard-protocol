/*
 * PROJECT: Rem AFK Bot (Fixed Version)
 * FEATURE: Auto Reply Private Only + Anti History Spam
 */

const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const qrcode = require('qrcode-terminal');

// ================= CONFIGURATION =================
const SESSION_FOLDER = 'auth_info_rem';
const AUTO_REPLY_MESSAGE = `*— Auto Reply by Rem 💙 —*

Maaf, *Tuan Fabian* sedang tidak aktif (OFF) sampai besok.
Pesan Anda telah Rem catat dan akan dibalas oleh Tuan Fabian segera setelah beliau kembali online.

Terima kasih sudah menunggu!`;
// =================================================

async function connectToWhatsApp() {
    const { state, saveCreds } = await useMultiFileAuthState(SESSION_FOLDER);

    const sock = makeWASocket({
        logger: pino({ level: 'silent' }),
        printQRInTerminal: true,
        auth: state,
        browser: ['Rem Guard Protocol', 'Chrome', '1.0.0'], // Biar keren pas di cek di Linked Device
        // Opsi tambahan agar koneksi lebih stabil
        connectTimeoutMs: 60000, 
        keepAliveIntervalMs: 10000,
        syncFullHistory: false // Matikan sync full history biar hemat memori
    });

    // === MENANGANI KONEKSI ===
    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;
        
        if (qr) {
            console.log('⏳ Silakan Scan QR Code untuk menghubungkan Rem:');
            qrcode.generate(qr, { small: true });
        }

        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect.error)?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('⚠️ Koneksi terputus. Mencoba reconnect...', shouldReconnect);
            if (shouldReconnect) {
                connectToWhatsApp();
            }
        } else if (connection === 'open') {
            console.log('✅ Rem Berhasil Terhubung! Siap menjaga chat.');
        }
    });

    sock.ev.on('creds.update', saveCreds);

    // === LOGIC PESAN MASUK (SUDAH DI-FIX) ===
    // Menambahkan parameter 'type' untuk membedakan pesan baru vs history
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        try {
            // [FIX 1] Filter Tipe Event
            // 'notify' = Pesan baru masuk (notifikasi)
            // 'append' = Pesan history/sinkronisasi
            if (type !== 'notify') return;

            const m = messages[0];

            if (!m.message) return;
            if (m.key.fromMe) return; // Jangan balas pesan sendiri
            if (m.key.remoteJid === 'status@broadcast') return; // Jangan balas status WA

            // [FIX 2] Filter Waktu (Timestamp)
            // Mencegah bot membalas pesan yang tertunda atau sisa history
            const messageTimestamp = typeof m.messageTimestamp === 'number' ? m.messageTimestamp : m.messageTimestamp.low;
            const now = Math.floor(Date.now() / 1000);
            
            // Jika pesan lebih tua dari 10 detik, abaikan
            if (now - messageTimestamp > 10) {
                return;
            }

            // [FILTER] Cek Grup vs Pribadi
            const isGroup = m.key.remoteJid.endsWith('@g.us');
            
            // Jika GRUP, diam saja
            if (isGroup) return;

            // Log Terminal
            const senderNumber = m.key.remoteJid.replace('@s.whatsapp.net', '');
            console.log(`📩 Pesan BARU Personal dari: ${senderNumber} -> Auto Reply Terkirim.`);

            // [AKSI] Kirim Balasan
            // Read dulu biar centang biru (opsional)
            await sock.readMessages([m.key]);

            // Kirim Pesan
            await sock.sendMessage(m.key.remoteJid, { 
                text: AUTO_REPLY_MESSAGE
            }, { quoted: m });

        } catch (err) {
            console.log('❌ Error handling message:', err);
        }
    });
}

connectToWhatsApp();