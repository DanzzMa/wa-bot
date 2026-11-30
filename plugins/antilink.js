const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, '..', 'data', 'antilink.json');

function loadData() {
  try { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { return {}; }
}
function saveData(d) {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(d, null, 2));
}

async function handleAntiLink(sock, msg, body, from, sender) {
  const data = loadData();
  if (!data[from]) return;

  const linkRegex = /https?:\/\/[^\s]+|chat\.whatsapp\.com\/[^\s]+/i;
  if (!linkRegex.test(body)) return;

  // check if sender is admin
  const meta = await sock.groupMetadata(from).catch(() => null);
  if (!meta) return;
  const admins = meta.participants.filter(p => p.admin).map(p => p.id);
  if (admins.includes(sender)) return; // admin exempt

  await sock.sendMessage(from, { delete: msg.key });
  await sock.sendMessage(from, {
    text: `⚠️ @${sender.split('@')[0]} link tidak diperbolehkan!`,
    mentions: [sender],
  });
}

function toggleAntiLink(from, enable) {
  const data = loadData();
  if (enable) data[from] = true; else delete data[from];
  saveData(data);
}

module.exports = { handleAntiLink, toggleAntiLink };
