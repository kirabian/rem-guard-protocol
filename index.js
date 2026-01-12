/*
 * PROJECT: Rem AFK Bot (Final Fix)
 * FEATURE: Strict Anti-History & Anti-Self Reply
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

// CATAT WAKTU BOT DINYALAKAN (Detik)
// Pesan apa pun yang waktunya sebelum ini akan DIABAIKAN.
const START_TIME = Math.floor(Date.now() / 1000); 
// =================================================

async function connectToWhatsApp() {
    const { state, saveCreds } = await useMultiFileAuthState(SESSION_FOLDER);

    const sock = makeWASocket({
        logger: pino({ level: 'silent' }),
        printQRInTerminal: true,
        auth: state,
        browser: ['Rem Guard Protocol', 'Chrome', '1.0.0'],
        connectTimeoutMs: 60000, 
        keepAliveIntervalMs: 10000,
        syncFullHistory: false 
    });

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;
        
        if (qr) {
            console.log('⏳ Silakan Scan QR Code:');
            qrcode.generate(qr, { small: true });
        }

        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect.error)?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('⚠️ Koneksi terputus. Reconnecting...', shouldReconnect);
            if (shouldReconnect) {
                connectToWhatsApp();
            }
        } else if (connection === 'open') {
            console.log('✅ Rem Berhasil Terhubung!');
            console.log(`⏰ Waktu Start Server: ${START_TIME}`);
            console.log('🛡️ Mengabaikan semua pesan sebelum waktu start.');
        }
    });

    sock.ev.on('creds.update', saveCreds);

    // === LOGIC PESAN ===
    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        try {
            if (type !== 'notify') return; // Hanya notifikasi baru

            const m = messages[0];
            if (!m.message) return;
            if (m.key.remoteJid === 'status@broadcast') return;

            // [FIX 1] DETEKSI NOMOR SENDIRI (MANUAL CHECK)
            // Kadang m.key.fromMe false kalau chat ke diri sendiri (Saved Messages)
            // Kita bandingkan nomor pengirim vs nomor bot login
            const botNumber = sock.user?.id?.split(':')[0] || '';
            const senderNumber = m.key.remoteJid.split('@')[0];
            
            if (m.key.fromMe || botNumber === senderNumber) {
                return; // Jangan balas chat dari diri sendiri
            }

            // [FIX 2] STRICT TIME FILTER (Anti History Spam)
            // Ambil waktu pesan (aman untuk iOS/Android/Web)
            let messageTimestamp = m.messageTimestamp;
            if (typeof messageTimestamp === 'object' && messageTimestamp !== null) {
                // Konversi Long object ke Number jika perlu
                messageTimestamp = messageTimestamp.low || messageTimestamp.toNumber?.() || START_TIME; 
            }
            
            // LOGIC UTAMA:
            // Jika waktu pesan LEBIH KECIL dari waktu bot dinyalakan ==> ITU PESAN LAMA/HISTORY
            if (messageTimestamp < START_TIME) {
                console.log(`[SKIP] Pesan lama dari ${senderNumber} (Time: ${messageTimestamp})`);
                return;
            }

            // [FILTER] Cek Grup
            if (m.key.remoteJid.endsWith('@g.us')) return;

            // Log Terminal
            console.log(`📩 Pesan BARU REAL-TIME dari: ${senderNumber}`);

            // [AKSI] Kirim Balasan
            await sock.readMessages([m.key]);
            
            // Delay sedikit biar terlihat natural (2 detik)
            setTimeout(async () => {
                await sock.sendMessage(m.key.remoteJid, { 
                    text: AUTO_REPLY_MESSAGE
                }, { quoted: m });
            }, 2000);

        } catch (err) {
            console.log('❌ Error:', err);
        }
    });
}

connectToWhatsApp();