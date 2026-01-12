/*
 * PROJECT: Rem AFK Bot
 * REPO: rem-guard-protocol
 * AUTHOR: Fabian Syah Al Ghiffari
 */

const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const qrcode = require('qrcode-terminal');

// ================= CONFIGURATION =================
const SESSION_FOLDER = 'auth_info_rem'; // Nama folder sesi login
// Pesan balasan otomatis ala Rem
const AUTO_REPLY_MESSAGE = `*— Auto Reply by Rem 💙 —*

Maaf, *Tuan Fabian* sedang tidak aktif (OFF) sampai besok.
Pesan Anda telah Rem catat dan akan dibalas oleh Tuan Fabian segera setelah beliau kembali online.

Terima kasih sudah menunggu!`;
// =================================================

async function connectToWhatsApp() {
    // Menyiapkan folder auth (menyimpan sesi login agar tidak scan QR ulang)
    const { state, saveCreds } = await useMultiFileAuthState(SESSION_FOLDER);

    const sock = makeWASocket({
        logger: pino({ level: 'silent' }), // Log error saja, biar terminal bersih
        printQRInTerminal: true, // QR Code muncul di terminal
        auth: state,
        // Konfigurasi Browser agar terdeteksi sebagai Desktop (biar keren tulisannya Rem OS)
        browser: ['Rem Guard Protocol', 'Chrome', '1.0.0'] 
    });

    // === MENANGANI KONEKSI ===
    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;
        
        if (qr) {
            console.log('⏳ Silakan Scan QR Code di bawah ini untuk menghubungkan Rem:');
            qrcode.generate(qr, { small: true });
        }

        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect.error)?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('⚠️ Koneksi terputus. Mencoba menghubungkan kembali Rem...', shouldReconnect);
            if (shouldReconnect) {
                connectToWhatsApp();
            }
        } else if (connection === 'open') {
            console.log('✅ Rem Berhasil Terhubung! Mode Penjaga Aktif.');
            console.log('✅ Siap membalas pesan Tuan Fabian secara otomatis.');
        }
    });

    // Simpan kredensial jika ada update
    sock.ev.on('creds.update', saveCreds);

    // === LOGIC AUTO REPLY (PESAN MASUK) ===
    sock.ev.on('messages.upsert', async ({ messages }) => {
        try {
            const m = messages[0];

            // 1. Filter: Pastikan pesan valid, bukan pesan sistem, dan bukan dari Tuan Fabian sendiri
            if (!m.message) return;
            if (m.key.fromMe) return; // Jangan balas pesan sendiri
            if (m.key.remoteJid === 'status@broadcast') return; // Jangan balas status WA

            // 2. Filter: Cek apakah GRUP atau PRIBADI
            // ID Grup berakhiran @g.us, Pribadi @s.whatsapp.net
            const isGroup = m.key.remoteJid.endsWith('@g.us');
            
            // JIKA GRUP: Rem diam saja (return)
            if (isGroup) return;

            // Log di terminal biar tau siapa yang chat
            const senderNumber = m.key.remoteJid.replace('@s.whatsapp.net', '');
            console.log(`📩 Pesan masuk dari: ${senderNumber} - Rem mengirim balasan otomatis.`);

            // 3. AKSI: Kirim Balasan
            // Menggunakan delay sedikit agar terlihat natural (seperti mengetik)
            await sock.readMessages([m.key]); // Tandai pesan sudah dibaca (Centang biru)
            
            // Kirim pesan teks
            await sock.sendMessage(m.key.remoteJid, { 
                text: AUTO_REPLY_MESSAGE
            }, { quoted: m }); // quoted: m (Reply pesan pengirim)

        } catch (err) {
            console.log('❌ Rem gagal memproses pesan:', err);
        }
    });
}

// Jalankan Bot
connectToWhatsApp();