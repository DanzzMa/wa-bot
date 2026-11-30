const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { randomBytes } = require('crypto');

const TMP = path.join(os.tmpdir(), 'danma-dl');
if (!fs.existsSync(TMP)) fs.mkdirSync(TMP, { recursive: true });

const YTDLP = fs.existsSync('/usr/local/bin/yt-dlp') ? '/usr/local/bin/yt-dlp' : 'yt-dlp';

function tmpFile(ext) {
  return path.join(TMP, `${Date.now()}_${randomBytes(3).toString('hex')}.${ext}`);
}

function cleanup(...files) {
  for (const f of files) {
    // yt-dlp sometimes appends ext, glob cleanup
    try {
      if (f && fs.existsSync(f)) fs.unlinkSync(f);
      // also check without double ext
      const base = f.replace(/\.[^.]+$/, '');
      for (const ext of ['.mp4', '.mp3', '.webm', '.part', '.ytdl']) {
        const p = base + ext;
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
    } catch {}
  }
}

async function handleDownload(sock, msg, from, cmd, url, reply) {
  if (!url) return reply('Kirim URL-nya. Contoh: .ytmp3 https://youtu.be/xxx');
  if (!/^https?:\/\//i.test(url)) return reply('URL tidak valid.');

  const id = `${Date.now()}_${randomBytes(3).toString('hex')}`;

  try {
    if (cmd === 'ytmp3') {
      const file = path.join(TMP, `${id}.%(ext)s`);
      const outFile = path.join(TMP, `${id}.mp3`);
      reply('⏳ Downloading audio...');
      execSync(`${YTDLP} -x --audio-format mp3 --no-playlist -o "${file}" "${url}"`, { timeout: 120000 });
      // yt-dlp might output with different name, find it
      const actual = findOutput(TMP, id, ['mp3', 'opus', 'webm', 'm4a']);
      if (!actual) throw new Error('Output file not found');
      await sock.sendMessage(from, {
        audio: fs.readFileSync(actual),
        mimetype: 'audio/mpeg',
        ptt: false,
      }, { quoted: msg });
      cleanup(actual);

    } else if (cmd === 'ytmp4') {
      const file = path.join(TMP, `${id}.%(ext)s`);
      reply('⏳ Downloading video...');
      execSync(`${YTDLP} -f "bv*[height<=720]+ba/b[height<=720]/b" --no-playlist --merge-output-format mp4 -o "${file}" "${url}"`, { timeout: 180000 });
      const actual = findOutput(TMP, id, ['mp4', 'webm', 'mkv']);
      if (!actual) throw new Error('Output file not found');
      await sock.sendMessage(from, {
        video: fs.readFileSync(actual),
        mimetype: 'video/mp4',
        caption: '🎬 Video downloaded',
      }, { quoted: msg });
      cleanup(actual);

    } else if (cmd === 'tiktok' || cmd === 'tt') {
      const file = path.join(TMP, `${id}.%(ext)s`);
      reply('⏳ Downloading TikTok...');
      execSync(`${YTDLP} -o "${file}" "${url}"`, { timeout: 120000 });
      const actual = findOutput(TMP, id, ['mp4', 'webm']);
      if (!actual) throw new Error('Output file not found');
      await sock.sendMessage(from, {
        video: fs.readFileSync(actual),
        mimetype: 'video/mp4',
        caption: '🎬 TikTok downloaded',
      }, { quoted: msg });
      cleanup(actual);

    } else if (cmd === 'igdl') {
      const file = path.join(TMP, `${id}.%(ext)s`);
      reply('⏳ Downloading Instagram...');
      execSync(`${YTDLP} -o "${file}" "${url}"`, { timeout: 120000 });
      const actual = findOutput(TMP, id, ['mp4', 'webm', 'jpg', 'png']);
      if (!actual) throw new Error('Output file not found');
      await sock.sendMessage(from, {
        video: fs.readFileSync(actual),
        mimetype: 'video/mp4',
        caption: '📸 Instagram downloaded',
      }, { quoted: msg });
      cleanup(actual);
    }

  } catch (e) {
    reply('❌ Gagal download. Cek URL atau coba lagi.\n' + (e.message || '').slice(0, 200));
  }
}

function findOutput(dir, id, exts) {
  // exact match first
  for (const ext of exts) {
    const p = path.join(dir, `${id}.${ext}`);
    if (fs.existsSync(p) && fs.statSync(p).size > 0) return p;
  }
  // fallback: any file starting with id
  const files = fs.readdirSync(dir).filter(f => f.startsWith(id) && !f.endsWith('.part'));
  if (files.length) return path.join(dir, files[0]);
  return null;
}

module.exports = { handleDownload };
