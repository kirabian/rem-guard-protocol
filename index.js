/*
 * PROJECT: Rem Bot with Menu
 * FEATURE: Interactive Menu & Anime Photo
 */

const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const qrcode = require('qrcode-terminal');
const fs = require('fs');
const path = require('path');

const SESSION_FOLDER = 'auth_info_rem';
const START_TIME = Math.floor(Date.now() / 1000);

const MENU_TEXT = `*━━━ REM BOT MENU ━━━*

1️⃣ *Menu* - Tampilkan menu ini
2️⃣ *Anime* - Kirim foto Rem
3️⃣ *Info* - Info Bot
4️⃣ *Ping* - Cek status bot

Ketik nomor atau nama fitur!`;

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
            if (shouldReconnect) {
                connectToWhatsApp();
            }
        } else if (connection === 'open') {
            console.log('✅ Rem Berhasil Terhubung!');
        }
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
        try {
            if (type !== 'notify') return;

            const m = messages[0];
            if (!m.message) return;
            if (m.key.remoteJid === 'status@broadcast') return;

            const botNumber = sock.user?.id?.split(':')[0] || '';
            const senderNumber = m.key.remoteJid.split('@')[0];

            if (m.key.fromMe || botNumber === senderNumber) return;
            if (m.key.remoteJid.endsWith('@g.us')) return;

            let messageTimestamp = m.messageTimestamp;
            if (typeof messageTimestamp === 'object' && messageTimestamp !== null) {
                messageTimestamp = messageTimestamp.low || messageTimestamp.toNumber?.() || START_TIME;
            }

            if (messageTimestamp < START_TIME) return;

            const userMessage = m.message.conversation?.toLowerCase() || m.message.extendedTextMessage?.text?.toLowerCase() || '';

            console.log(`📩 Pesan dari ${senderNumber}: ${userMessage}`);

            await sock.readMessages([m.key]);

            // Menu
            if (userMessage.includes('menu') || userMessage === '1') {
                await sock.sendMessage(m.key.remoteJid, { text: MENU_TEXT }, { quoted: m });
            }

            // Anime Photo
            else if (userMessage.includes('anime') || userMessage === '2') {
                const imagePath = path.join(__dirname, 'rem.jpg');
                
                if (fs.existsSync(imagePath)) {
                    await sock.sendMessage(m.key.remoteJid, {
                        image: fs.readFileSync(imagePath),
                        caption: '*✨ Rem Anime ✨*'
                    }, { quoted: m });
                } else {
                    await sock.sendMessage(m.key.remoteJid, { 
                        text: '❌ File foto tidak ditemukan. Letakkan rem.jpg di folder utama bot.' 
                    }, { quoted: m });
                }
            }

            // Info
            else if (userMessage.includes('info') || userMessage === '3') {
                await sock.sendMessage(m.key.remoteJid, {
                    text: '*ℹ️ INFO BOT*\n\nNama: Rem Bot\nVersi: 1.0\nPengembang: Fabian'
                }, { quoted: m });
            }

            // Ping
            else if (userMessage.includes('ping') || userMessage === '4') {
                await sock.sendMessage(m.key.remoteJid, {
                    text: '🏓 Pong! Bot aktif dan responsif.'
                }, { quoted: m });
            }

        } catch (err) {
            console.log('❌ Error:', err);
        }
    });
}

connectToWhatsApp();