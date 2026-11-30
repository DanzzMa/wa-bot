const { toggleAntiLink } = require('./antilink');

async function handleAdmin(sock, msg, from, sender, cmd, text, reply, isGroup) {
  if (!isGroup) return reply('❌ Command ini hanya untuk grup.');

  const meta = await sock.groupMetadata(from).catch(() => null);
  if (!meta) return reply('❌ Gagal ambil data grup.');

  const admins = meta.participants.filter(p => p.admin).map(p => p.id);
  if (!admins.includes(sender)) return reply('❌ Hanya admin grup.');

  const mentioned = msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];
  const target = mentioned[0] || (text ? text.replace(/[^0-9]/g, '') + '@s.whatsapp.net' : null);

  switch (cmd) {
    case 'kick':
      if (!target) return reply('Tag/ketik nomor yang mau di-kick.');
      await sock.groupParticipantsUpdate(from, [target], 'remove');
      return reply(`✅ Kicked @${target.split('@')[0]}`);

    case 'add':
      if (!target) return reply('Ketik nomor yang mau ditambahkan. Contoh: .add 628xxx');
      await sock.groupParticipantsUpdate(from, [target], 'add');
      return reply(`✅ Added @${target.split('@')[0]}`);

    case 'promote':
      if (!target) return reply('Tag user yang mau di-promote.');
      await sock.groupParticipantsUpdate(from, [target], 'promote');
      return reply(`✅ Promoted @${target.split('@')[0]}`);

    case 'demote':
      if (!target) return reply('Tag user yang mau di-demote.');
      await sock.groupParticipantsUpdate(from, [target], 'demote');
      return reply(`✅ Demoted @${target.split('@')[0]}`);

    case 'antilink': {
      const on = text?.toLowerCase() === 'on';
      const off = text?.toLowerCase() === 'off';
      if (!on && !off) return reply('Gunakan: .antilink on / .antilink off');
      toggleAntiLink(from, on);
      return reply(`✅ Anti-link ${on ? 'aktif' : 'nonaktif'}`);
    }
  }
}

module.exports = { handleAdmin };
