import fs from 'fs'
import path from 'path'
import { randomBytes } from 'crypto'
import { spawn } from 'child_process'
import * as zapoNs from 'zapo-js'
import webp from 'node-webpmux'

const proto = zapoNs.proto ?? zapoNs.default?.proto

const FFMPEG_BIN = process.env.FFMPEG_PATH || 'ffmpeg'
const MAX_AUDIO_SEC = 10
const MAX_VIDEO_SEC = 10
const MAX_STICKER_BYTES = 1024 * 1024
const packName = () => global.packname || 'Meme pack'
const authorName = () => global.author || 'by BocaHitam'
const SLOT_TTL_MS = 10 * 60 * 1000
const MAX_USER_SLOTS = 200
const COOLDOWN_MS = 3000
const SA_TMP_DIR = path.join(process.cwd(), 'tmp', 'sticker-audio')

const userSlots = (global._stickerAudioSlots = global._stickerAudioSlots || new Map())
const cooldowns = (global._stickerAudioCooldown = global._stickerAudioCooldown || new Map())

/* ================================================================== */
/*  util file & slot per-user (RAM + TTL 10 menit)                    */
/* ================================================================== */
function tmpPath(filename) {
    fs.mkdirSync(SA_TMP_DIR, { recursive: true })
    return path.join(SA_TMP_DIR, filename)
}

function hapusFile(...paths) {
    for (const p of paths) {
        try { fs.unlinkSync(p) } catch { /* abaikan */ }
    }
}

function cleanExpiredSlots() {
    const now = Date.now()
    for (const [k, v] of userSlots) {
        if (!v || now - v.updatedAt > SLOT_TTL_MS) userSlots.delete(k)
    }
    while (userSlots.size > MAX_USER_SLOTS) {
        const oldestKey = userSlots.keys().next().value
        if (oldestKey !== undefined) userSlots.delete(oldestKey)
        else break
    }
}

function getUserSlot(jid) {
    cleanExpiredSlots()
    return userSlots.get(jid) || null
}

function setUserSlot(jid, patch) {
    cleanExpiredSlots()
    const cur = getUserSlot(jid) || {}
    const next = { ...cur, ...patch, updatedAt: Date.now() }
    userSlots.delete(jid)
    userSlots.set(jid, next)
    return next
}

/* ================================================================== */
/*  helper protobuf wire field 26 (embedded audioMessage)             */
/* ================================================================== */
const varint = (n) => {
    const out = []
    while (n > 127) {
        out.push((n & 127) | 128)
        n >>>= 7
    }
    out.push(n)
    return out
}

const field = (num, bytes) =>
    Uint8Array.from([...varint((num << 3) | 2), ...varint(bytes.length), ...bytes])

/* ================================================================== */
/*  ffmpeg terkelola (timeout + kill)                                 */
/* ================================================================== */
function runFfmpeg(args, label, timeoutMs) {
    return new Promise((resolve, reject) => {
        const proc = spawn(FFMPEG_BIN, args, { stdio: ['ignore', 'ignore', 'pipe'] })
        let stderr = ''
        proc.stderr.on('data', (d) => { if (stderr.length < 2000) stderr += d })
        const timer = setTimeout(() => {
            proc.kill('SIGKILL')
            reject(new Error(`${label}: ffmpeg timeout`))
        }, timeoutMs)
        proc.on('error', (e) => { clearTimeout(timer); reject(e) })
        proc.on('close', (code) => {
            clearTimeout(timer)
            if (code === 0) resolve()
            else reject(new Error(`${label}: ffmpeg exit ${code} ${stderr.trim().slice(-200)}`))
        })
    })
}

async function ffmpegConvert(inputBuf, inExt, outExt, args, label, timeoutMs) {
    const id = `${Date.now()}_${randomBytes(4).toString('hex')}`
    const inPath = tmpPath(`sa_${label}_in_${id}.${inExt}`)
    const outPath = tmpPath(`sa_${label}_out_${id}.${outExt}`)
    try {
        fs.writeFileSync(inPath, inputBuf)
        await runFfmpeg(
            ['-y', '-loglevel', 'error', '-nostdin', '-threads', '1', '-i', inPath, ...args, outPath],
            label,
            timeoutMs
        )
        if (!fs.existsSync(outPath) || fs.statSync(outPath).size === 0) {
            throw new Error(`${label}: hasil konversi kosong`)
        }
        return fs.readFileSync(outPath)
    } finally {
        hapusFile(inPath, outPath)
    }
}

const OPUS_ARGS = [
    '-vn', '-map_metadata', '-1',
    '-c:a', 'libopus', '-b:a', '64k', '-ar', '48000', '-ac', '1',
    '-f', 'ogg'
]

const toOpusTrimmed = (buf) =>
    ffmpegConvert(buf, 'bin', 'ogg', ['-t', String(MAX_AUDIO_SEC), ...OPUS_ARGS], 'opus', 30000)

async function extractAudioFromVideo(buf) {
    try {
        return await ffmpegConvert(buf, 'mp4', 'ogg', ['-t', String(MAX_VIDEO_SEC), ...OPUS_ARGS], 'vidaudio', 30000)
    } catch {
        // video tanpa stream audio tetap bisa jadi stiker biasa
        return null
    }
}

const toStaticWebp = (buf) =>
    ffmpegConvert(buf, 'bin', 'webp', [
        '-frames:v', '1',
        '-vf', 'format=rgba,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000',
        '-c:v', 'libwebp', '-lossless', '0', '-q:v', '80',
        '-f', 'webp'
    ], 'webp', 30000)

const toAnimatedWebp = (buf, quality = 50, fps = 10) =>
    ffmpegConvert(buf, 'mp4', 'webp', [
        '-t', String(MAX_VIDEO_SEC),
        '-fs', '0.7M',
        '-an',
        '-vf', `fps=${fps},scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000,format=yuva420p`,
        '-c:v', 'libwebp', '-lossless', '0', '-q:v', String(quality),
        '-preset', 'default', '-loop', '0',
        '-f', 'webp'
    ], 'animwebp', 45000)

/* ================================================================== */
/*  webp: validasi, ukuran, exif                                      */
/* ================================================================== */
const isWebp = (b) =>
    Buffer.isBuffer(b) &&
    b.length >= 30 &&
    b.toString('ascii', 0, 4) === 'RIFF' &&
    b.toString('ascii', 8, 12) === 'WEBP'

const parseWebp = (b) => {
    if (!isWebp(b)) throw new Error('Hasil konversi bukan WebP valid')
    const c = b.toString('ascii', 12, 16)
    if (c === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff, isAnimated: false }
    if (c === 'VP8L') return { width: 1 + (b[21] | ((b[22] & 0x3f) << 8)), height: 1 + ((b[22] >> 6) | (b[23] << 2) | ((b[24] & 0x0f) << 10)), isAnimated: false }
    if (c === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3), isAnimated: (b[20] & 2) !== 0 }
    throw new Error(`Chunk WebP tidak didukung: ${c}`)
}

function buildExif(pack, author) {
    const json = {
        'sticker-pack-id': randomBytes(32).toString('hex'),
        'sticker-pack-name': pack,
        'sticker-pack-publisher': author,
        emojis: ['']
    }
    const exifAttr = Buffer.from([0x49, 0x49, 0x2A, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00])
    const jsonBuffer = Buffer.from(JSON.stringify(json), 'utf8')
    const exif = Buffer.concat([exifAttr, jsonBuffer])
    exif.writeUIntLE(jsonBuffer.length, 14, 4)
    return exif
}

async function pasangExif(webpBuf) {
    if (!Buffer.isBuffer(webpBuf)) return webpBuf
    try {
        const img = new webp.Image()
        // node-webpmux 3.2+ : load()/save(null); versi lama : loadBuffer()/saveBuffer()
        if (typeof img.loadBuffer === 'function') await img.loadBuffer(webpBuf)
        else await img.load(webpBuf)
        img.exif = buildExif(packName(), authorName())
        const out = typeof img.saveBuffer === 'function' ? await img.saveBuffer() : await img.save(null)
        return isWebp(out) ? out : webpBuf
    } catch (e) {
        console.warn('[SA] gagal memasang metadata stiker:', e?.message || e)
        return webpBuf
    }
}

async function prepareStickerWebp(rawBuf, { fromSticker = false, fromVideo = false }) {
    const buf = Buffer.from(rawBuf)
    if (fromSticker && isWebp(buf)) {
        try {
            const withExif = await pasangExif(buf)
            return { buf: withExif, webp: parseWebp(withExif) }
        } catch {
            // lanjut konversi ulang
        }
    }
    if (fromVideo) {
        let converted = await toAnimatedWebp(buf, 50, 10)
        let withExif = await pasangExif(converted)
        if (withExif.length > MAX_STICKER_BYTES) {
            converted = await toAnimatedWebp(buf, 35, 8)
            const retryExif = await pasangExif(converted)
            withExif = retryExif.length <= MAX_STICKER_BYTES ? retryExif : converted
        }
        return { buf: withExif, webp: parseWebp(withExif) }
    }
    const baseWebp = isWebp(buf) ? buf : await toStaticWebp(buf)
    const withExif = await pasangExif(baseWebp)
    return { buf: withExif, webp: parseWebp(withExif) }
}

/* ================================================================== */
/*  kirim stiker / stiker audio lewat client zapo-js                  */
/* ================================================================== */
async function kirim(client, chatId, m, content, extra = {}) {
    try {
        return await client.message.send(chatId, content, { ...extra, quote: m })
    } catch {
        // kalau format quote ditolak, kirim tanpa quote
        return await client.message.send(chatId, content, extra)
    }
}

async function sendStickerAudio(client, chatId, m, { stickerBuf, webp, opusBuf }) {
    if (!opusBuf?.length) {
        await kirim(client, chatId, m, {
            type: 'sticker',
            media: stickerBuf,
            mimetype: 'image/webp'
        })
        return
    }

    if (!proto?.Message?.AudioMessage) throw new Error('proto.Message.AudioMessage tidak ditemukan di zapo-js')

    const [aud, stk] = await Promise.all([
        client.message.upload(opusBuf, { type: 'audio' }),
        client.message.upload(stickerBuf, { type: 'image' })
    ])

    const audioBytes = proto.Message.AudioMessage.encode({
        ...aud,
        mimetype: 'audio/ogg; codecs=opus',
        ptt: true
    }).finish()

    await kirim(
        client,
        chatId,
        m,
        {
            stickerMessage: {
                ...stk,
                mimetype: 'image/webp',
                height: webp.height,
                width: webp.width,
                isAnimated: webp.isAnimated,
                $unknowns: [field(26, audioBytes)]
            }
        },
        { additionalAttributes: { type: 'media' } }
    )
}

/* ================================================================== */
/*  handler                                                           */
/* ================================================================== */
let handler = async (m, { conn, args, command, usedPrefix, isOwner }) => {
    const client = conn._client
    if (!client?.message?.upload || !client?.message?.send) {
        throw 'Client zapo-js (conn._client) tidak tersedia.'
    }

    const sender = m.sender
    const sub = String(args?.[0] || '').toLowerCase().trim()
    const react = async (emoji) => {
        try { await conn.sendMessage(m.chat, { react: { text: emoji, key: m.key } }) } catch { /* abaikan */ }
    }

    if (['reset', 'clear', 'hapus'].includes(sub)) {
        userSlots.delete(sender)
        return m.reply('Stiker dan audio tersimpan milikmu dihapus.')
    }

    if (!isOwner) {
        const last = cooldowns.get(sender) || 0
        if (Date.now() - last < COOLDOWN_MS) return
        cooldowns.set(sender, Date.now())
    }

    const q = m.quoted ? m.quoted : m
    const msg = q.msg || q
    const mime = msg.mimetype || q.mediaType || ''
    const hasVideo = /video/.test(mime)
    const hasSticker = /webp/.test(mime)
    const hasImage = /image/.test(mime) && !hasSticker
    const hasAudio = /audio/.test(mime)
    const hasVisual = hasVideo || hasSticker || hasImage
    const forceSetOnly = sub === 'set'
    const curSlot = getUserSlot(sender)

    if (!hasVisual && !hasAudio) {
        return m.reply(
            `Stiker Audio (maks ${MAX_AUDIO_SEC} detik)\n\n` +
            `Cara pakai:\n` +
            `- Reply video bersuara dengan ${usedPrefix}${command} (langsung jadi stiker audio)\n` +
            `- Atau reply stiker/foto dan audio/VN dengan ${usedPrefix}${command} (urutan bebas)\n` +
            `- ${usedPrefix}${command} reset untuk menghapus antrian`
        )
    }

    if (msg.viewOnce) return m.reply('Pesan sekali lihat tidak bisa diproses.')

    await react('⏳')

    try {
        // jalur langsung: video bersuara -> stiker animasi + ekstrak audio otomatis
        if (hasVideo && !forceSetOnly) {
            const rawVid = await q.download()
            if (!rawVid?.length) throw new Error('Gagal mengunduh video')

            const { buf: stickerBuf, webp } = await prepareStickerWebp(rawVid, { fromVideo: true })
            const extractedOpus = await extractAudioFromVideo(rawVid)
            const opusBuf = extractedOpus || curSlot?.opusBuf || null

            await sendStickerAudio(client, m.chat, m, { stickerBuf, webp, opusBuf })

            if (opusBuf) userSlots.delete(sender)
            await react('✅')
            return
        }

        let slot = curSlot || {}

        if (hasVisual) {
            const rawBuf = await q.download()
            if (!rawBuf?.length) throw new Error('Gagal mengunduh stiker/foto/video')

            const { buf: stickerBuf, webp } = await prepareStickerWebp(rawBuf, {
                fromSticker: hasSticker,
                fromVideo: hasVideo
            })

            slot = setUserSlot(sender, { stickerBuf, webp })

            if (forceSetOnly || !slot.opusBuf) {
                await react('✅')
                return
            }
        } else if (hasAudio) {
            const rawAud = await q.download()
            if (!rawAud?.length) throw new Error('Gagal mengunduh audio')

            const opusBuf = await toOpusTrimmed(rawAud)
            slot = setUserSlot(sender, { opusBuf })

            if (!slot.stickerBuf) {
                await react('✅')
                return
            }
        }

        if (!slot?.stickerBuf || !slot?.opusBuf) {
            throw new Error('Stiker atau audio belum lengkap')
        }

        await sendStickerAudio(client, m.chat, m, {
            stickerBuf: slot.stickerBuf,
            webp: slot.webp,
            opusBuf: slot.opusBuf
        })

        userSlots.delete(sender)
        await react('✅')
    } catch (error) {
        console.error('[SA ERROR]', error?.stack || error)
        await react('❌')
        await m.reply('Gagal memproses .sa: ' + (error?.message || 'error tidak diketahui'))
    }
}

handler.help = ['sa', 'stcaudio', 'saudio', 'stikeraudio']
handler.tags = ['sticker']
handler.command = /^(sa|stcaudio|saudio|stikeraudio)$/i

export default handler
