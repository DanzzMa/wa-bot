const { exec } = require('child_process');
const util = require('util');

const config = require('../config');

function isOwner(sender) {
  return sender === config.ownerJid;
}

async function handleOwner(sock, msg, from, sender, command, text, reply, isGroup) {
  if (!isOwner(sender)) return reply('❌ Khusus owner.');

  switch (command) {
    case 'broadcast':
    case 'bc': {
      if (!text) return reply('Contoh: .broadcast Halo semua!');
      const groups = await sock.groupFetchAllParticipating();
      const ids = Object.keys(groups);
      let sent = 0;
      for (const gid of ids) {
        try {
          await sock.sendMessage(gid, { text: `📢 *Broadcast*\n\n${text}` });
          sent++;
        } catch {}
      }
      return reply(`✅ Broadcast terkirim ke ${sent}/${ids.length} grup.`);
    }

    case 'block': {
      const target = getTarget(msg, text);
      if (!target) return reply('Tag/ketik nomor. Contoh: .block 628xxx');
      await sock.updateBlockStatus(target, 'block');
      return reply(`✅ Blocked ${target.split('@')[0]}`);
    }

    case 'unblock': {
      const target = getTarget(msg, text);
      if (!target) return reply('Tag/ketik nomor. Contoh: .unblock 628xxx');
      await sock.updateBlockStatus(target, 'unblock');
      return reply(`✅ Unblocked ${target.split('@')[0]}`);
    }

    case 'join': {
      if (!text) return reply('Kirim link grup. Contoh: .join https://chat.whatsapp.com/xxx');
      const code = text.match(/chat\.whatsapp\.com\/([A-Za-z0-9]+)/)?.[1];
      if (!code) return reply('❌ Link tidak valid.');
      await sock.groupAcceptInvite(code);
      return reply('✅ Joined!');
    }

    case 'leave': {
      if (!isGroup) return reply('❌ Gunakan di grup.');
      await sock.groupLeave(from);
      break;
    }

    case 'ban': {
      if (!isGroup) return reply('❌ Gunakan di grup.');
      const target = getTarget(msg, text);
      if (!target) return reply('Tag user yang mau di-ban.');
      await sock.groupParticipantsUpdate(from, [target], 'remove');
      return reply(`✅ Banned ${target.split('@')[0]}`);
    }

    case 'restart': {
      reply('🔄 Restarting bot...');
      setTimeout(() => process.exit(0), 1000); // PM2 auto-restart
      break;
    }

    case 'setprefix': {
      if (!text) return reply('Contoh: .setprefix !');
      global.BOT_PREFIX = text.trim().charAt(0);
      return reply(`✅ Prefix diubah ke: ${global.BOT_PREFIX}`);
    }

    case 'setowner': {
      const number = text.replace(/\D/g, '');
      if (!/^\d{8,15}$/.test(number)) return reply('Format: .setowner 628xxxxxxxxxx');
      config.saveSettings({ ownerNumber: number });
      return reply(`✅ Nomor owner disimpan: ${number}`);
    }

    case 'setwm': {
      const [pack, ...authorParts] = text.split('|').map(x => x.trim());
      const author = authorParts.join(' | ');
      if (!pack || !author || pack.length > 60 || author.length > 60) return reply('Format: .setwm Nama Pack | Nama Author');
      config.saveSettings({ stickerPack: pack, stickerAuthor: author });
      return reply(`✅ Watermark sticker disimpan.\nPack: ${pack}\nAuthor: ${author}`);
    }

    case 'getconfig': {
      const s = config.getSetting;
      return reply(`⚙️ *BOT SETTINGS*\n\nOwner: ${s('ownerNumber', config.ownerNumber)}\nPack: ${s('stickerPack', config.stickerPack)}\nAuthor: ${s('stickerAuthor', config.stickerAuthor)}\nPrefix: ${global.BOT_PREFIX || config.prefix}`);
    }

    case 'status': {
      const os = require('os');
      const uptime = formatUptime(process.uptime());
      const sysUp = formatUptime(os.uptime());
      const totalMem = (os.totalmem() / 1073741824).toFixed(1);
      const usedMem = ((os.totalmem() - os.freemem()) / 1073741824).toFixed(1);
      const load = os.loadavg().map(l => l.toFixed(2)).join(' / ');
      return reply(
        `🤖 *Danma Bot Status*\n\n` +
        `⏱️ Bot uptime: ${uptime}\n` +
        `🖥️ Server uptime: ${sysUp}\n` +
        `🧠 RAM: ${usedMem}/${totalMem} GB\n` +
        `💻 Load: ${load}\n` +
        `📡 Platform: ${os.platform()} ${os.arch()}`
      );
    }

    case 'eval':
    case '>': {
      if (!text) return reply('Contoh: .eval 2+2');
      try {
        const result = await eval(`(async () => { ${text} })()`);
        return reply(`📤 ${util.inspect(result, { depth: 2 }).slice(0, 3000)}`);
      } catch (e) {
        return reply(`❌ ${e.message?.slice(0, 500)}`);
      }
    }

    case 'exec':
    case '$': {
      if (!text) return reply('Contoh: .exec ls -la');
      exec(text, { timeout: 30000 }, (err, stdout, stderr) => {
        const out = (stdout || '') + (stderr || '');
        reply(`💻 ${out.slice(0, 3000) || 'No output'}${err ? `\n❌ ${err.message}` : ''}`);
      });
      break;
    }

    default:
      return reply('❌ Command owner tidak dikenal.');
  }
}

function getTarget(msg, text) {
  const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  return mentioned[0] || (text ? text.replace(/[^0-9]/g, '') + '@s.whatsapp.net' : null);
}

function formatUptime(sec) {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${d}d ${h}h ${m}m`;
}

module.exports = { handleOwner, isOwner };
