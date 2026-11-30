const { execSync } = require('child_process');
const os = require('os');

function handlePing(text) {
  const target = text?.trim() || '8.8.8.8';
  // sanitize: only allow hostname/IP chars
  if (!/^[\w.\-:]+$/.test(target)) return '❌ Target tidak valid.';
  try {
    const out = execSync(`ping -c 4 -W 3 ${target}`, { timeout: 15000 }).toString();
    const stats = out.match(/rtt min\/avg\/max\/mdev = (.+)/)?.[1] || '';
    const loss = out.match(/([\d.]+)% packet loss/)?.[1] || '?';
    return `🏓 *Ping ${target}*\n\n📊 ${stats}\n📉 Packet loss: ${loss}%`;
  } catch (e) {
    return `❌ Ping gagal: ${e.message?.slice(0, 150)}`;
  }
}

async function handleSpeedtest(reply) {
  reply('⏳ Speedtest sedang berjalan... (±30 detik)');
  try {
    const out = execSync('speedtest-cli --simple', { timeout: 120000 }).toString().trim();
    // out format: "Ping: X ms\nDownload: X Mbit/s\nUpload: X Mbit/s"
    const lines = out.split('\n');
    const ping = lines[0] || '';
    const dl = lines[1] || '';
    const ul = lines[2] || '';

    const uptime = formatUptime(os.uptime());
    const load = os.loadavg().map(l => l.toFixed(2)).join(' / ');
    const totalMem = (os.totalmem() / 1073741824).toFixed(1);
    const freeMem = (os.freemem() / 1073741824).toFixed(1);
    const usedMem = (totalMem - freeMem).toFixed(1);

    return `🚀 *Speedtest Result*\n\n` +
      `📡 ${ping}\n` +
      `⬇️ ${dl}\n` +
      `⬆️ ${ul}\n\n` +
      `🖥️ *Server Info*\n` +
      `⏱️ Uptime: ${uptime}\n` +
      `💻 Load: ${load}\n` +
      `🧠 RAM: ${usedMem}/${totalMem} GB`;
  } catch (e) {
    return `❌ Speedtest gagal: ${e.message?.slice(0, 150)}`;
  }
}

function formatUptime(sec) {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${d}d ${h}h ${m}m`;
}

module.exports = { handlePing, handleSpeedtest };
