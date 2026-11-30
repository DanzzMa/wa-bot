const crypto = require('crypto');

const RARITIES = [
  { id: 'common', name: 'Common', rate: 45, shard: 1, emoji: '⚪' },
  { id: 'rare', name: 'Rare', rate: 30, shard: 3, emoji: '🔵' },
  { id: 'epic', name: 'Epic', rate: 15, shard: 10, emoji: '🟣' },
  { id: 'legendary', name: 'Legendary', rate: 8, shard: 30, emoji: '🟡' },
  { id: 'mythic', name: 'Mythic', rate: 1.8, shard: 100, emoji: '🔴' },
  { id: 'divine', name: 'Divine', rate: 0.2, shard: 300, emoji: '✨' },
];
const REWARDS = [
  ['common_slime', 'Slime Familiar', 'common', '🟢', 'Pet'], ['common_goblin', 'Goblin Scout', 'common', '👺', 'Character'], ['common_herb', 'Healing Herb', 'common', '🌿', 'Material'], ['common_coin', 'Lucky Coin', 'common', '🪙', 'Item'], ['common_bat', 'Cave Bat', 'common', '🦇', 'Character'], ['common_sword', 'Rusty Sword', 'common', '🗡️', 'Equipment'],
  ['rare_wolf', 'Moon Wolf', 'rare', '🐺', 'Pet'], ['rare_elf', 'Forest Elf', 'rare', '🧝', 'Character'], ['rare_steel', 'Steel Guardian', 'rare', '🛡️', 'Equipment'], ['rare_mermaid', 'Azure Mermaid', 'rare', '🧜', 'Character'], ['rare_potion', 'Mana Crystal', 'rare', '🔷', 'Material'], ['rare_fox', 'Spirit Fox', 'rare', '🦊', 'Pet'],
  ['epic_dragon', 'Young Dragon', 'epic', '🐉', 'Pet'], ['epic_valkyrie', 'Valkyrie', 'epic', '⚔️', 'Character'], ['epic_necro', 'Bone Oracle', 'epic', '💀', 'Character'], ['epic_golem', 'Titan Golem', 'epic', '🗿', 'Character'], ['epic_staff', 'Arcane Staff', 'epic', '🪄', 'Equipment'], ['epic_kraken', 'Abyssal Kraken', 'epic', '🦑', 'Pet'],
  ['legendary_phoenix', 'Phoenix Lord', 'legendary', '🔥', 'Character'], ['legendary_void', 'Void Knight', 'legendary', '🕳️', 'Character'], ['legendary_katana', 'Celestial Katana', 'legendary', '⚔️', 'Equipment'], ['legendary_angel', 'Fallen Angel', 'legendary', '😇', 'Character'], ['legendary_treasure', 'Dragon Treasure', 'legendary', '💰', 'Item'],
  ['mythic_ancient', 'Ancient Dragon', 'mythic', '🐲', 'Pet'], ['mythic_sovereign', 'Shadow Sovereign', 'mythic', '👑', 'Character'], ['mythic_cosmos', 'Cosmic Empress', 'mythic', '🌌', 'Character'], ['mythic_relic', 'Eternal Relic', 'mythic', '🔱', 'Equipment'],
  ['divine_creator', 'Celestial Creator', 'divine', '🌟', 'Character'], ['divine_seraph', 'Seraphim Prime', 'divine', '👼', 'Character'], ['divine_worldstone', 'World Creation Stone', 'divine', '💎', 'Item'],
].map(([id, name, rarity, emoji, type]) => ({ id, name, rarity, emoji, type }));
const DAILY = [
  { id: 'login', name: 'Daily Login', key: 'login', goal: 1, reward: 2 },
  { id: 'open', name: 'Open Gacha', key: 'open', goal: 1, reward: 1 },
  { id: 'summon', name: 'Summoner', key: 'summon', goal: 1, reward: 2 },
  { id: 'collection', name: 'Collector', key: 'collection', goal: 1, reward: 1 },
  { id: 'activity', name: 'Daily Player', key: 'activity', goal: 3, reward: 3 },
];
const WEEKLY = [
  { id: 'summon20', name: 'Weekly Summoner', key: 'summon', goal: 20, reward: 20 },
  { id: 'new3', name: 'New Collector', key: 'newItems', goal: 3, reward: 15 },
  { id: 'login5', name: 'Dedicated Player', key: 'loginDays', goal: 5, reward: 15 },
];
const STREAK_REWARDS = [2, 2, 3, 3, 5, 5, 10];
function dayKey(now = Date.now()) { return new Date(now).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }); }
function weekKey(now = Date.now()) { const d = new Date(new Date(now).toLocaleString('en-US', { timeZone: 'Asia/Jakarta' })); const day = d.getDay() || 7; d.setDate(d.getDate() - day + 1); return d.toLocaleDateString('en-CA'); }
function fmt(n) { return Number(n || 0).toLocaleString('id-ID'); }
function ensure(data) {
  data.gacha ||= { users: {}, banners: {}, history: [], transactions: [], settings: { rates: RARITIES.map(x => ({ id: x.id, rate: x.rate })), pityLegendary: 80, pityMythic: 150, pityDivine: 300 } };
  data.gacha.banners ||= { standard: { name: 'Standard Banner', active: true, rates: null }, event: { name: 'Event Banner', active: false, rates: null }, limited: { name: 'Limited Banner', active: false, rates: null } };
  data.gacha.users ||= {}; data.gacha.history ||= []; data.gacha.transactions ||= [];
  data.gacha.banners ||= {};
  data.gacha.banners.standard ||= { name: 'Standard Banner', active: true, rates: null };
  data.gacha.banners.event ||= { name: 'Event Banner', active: false, rates: null };
  data.gacha.banners.limited ||= { name: 'Limited Banner', active: false, rates: null };
  data.gacha.settings ||= {};
  return data.gacha;
}
function user(g, jid) {
  return g.users[jid] ||= { tickets: 0, shards: 0, collection: {}, pity: {}, daily: { key: '', progress: {}, claimed: [] }, weekly: { key: '', progress: {}, claimed: [] }, streak: { last: '', count: 0 }, stats: { summons: 0, highest: 0, mythic: 0, divine: 0, newItems: 0, loginDays: 0 }, cooldown: 0 };
}
function reset(u) {
  const dk = dayKey(); const wk = weekKey();
  if (u.daily.key !== dk) u.daily = { key: dk, progress: {}, claimed: [] };
  if (u.weekly.key !== wk) u.weekly = { key: wk, progress: {}, claimed: [] };
}
function touch(u, key, n = 1) {
  reset(u); for (const q of DAILY) if (q.key === key) u.daily.progress[q.id] = Math.min(q.goal, (u.daily.progress[q.id] || 0) + n); for (const q of WEEKLY) if (q.key === key) u.weekly.progress[q.id] = Math.min(q.goal, (u.weekly.progress[q.id] || 0) + n);
  if (key !== 'activity') u.daily.progress.activity = Math.min(3, (u.daily.progress.activity || 0) + n);
}
function rarity(g, u) {
  const pity = u.pity.standard || 0; const s = g.settings; if (pity + 1 >= s.pityDivine) return 'divine'; if (pity + 1 >= s.pityMythic) return 'mythic'; if (pity + 1 >= s.pityLegendary) return 'legendary';
  let n = Math.random() * 100; for (const r of RARITIES) { const rate = Number(g.settings.rates?.find(x => x.id === r.id)?.rate ?? r.rate); if ((n -= rate) < 0) return r.id; } return 'common';
}
function getRarity(id) { return RARITIES.find(x => x.id === id) || RARITIES[0]; }
function summonOne(g, u, banner = 'standard') {
  const r = rarity(g, u); const pool = REWARDS.filter(x => x.rarity === r); const reward = pool[Math.floor(Math.random() * pool.length)]; const duplicate = Boolean(u.collection[reward.id]); u.collection[reward.id] = (u.collection[reward.id] || 0) + 1; const rr = getRarity(r);
  if (duplicate) u.shards += rr.shard; u.stats.summons++; u.stats.highest = Math.max(u.stats.highest, RARITIES.findIndex(x => x.id === r)); if (r === 'mythic') u.stats.mythic++; if (r === 'divine') u.stats.divine++; u.pity.standard = ['legendary', 'mythic', 'divine'].includes(r) ? 0 : (u.pity.standard || 0) + 1;
  return { reward, rarity: rr, duplicate };
}
function ticketTx(g, jid, amount, reason, actor = jid) { const u = user(g, jid); const before = u.tickets; u.tickets += amount; g.transactions.push({ id: crypto.randomUUID(), actor, recipient: jid, amount, before, after: u.tickets, reason, at: Date.now() }); return u.tickets; }
function questView(u) { reset(u); return ['✦ *DAILY QUEST* ✦', ...DAILY.map(q => `• ${q.name}: ${u.daily.progress[q.id] || 0}/${q.goal} — ${u.daily.claimed.includes(q.id) ? 'claimed' : `+${q.reward} ticket`}`), '', '✦ *WEEKLY QUEST* ✦', ...WEEKLY.map(q => `• ${q.name}: ${u.weekly.progress[q.id] || 0}/${q.goal} — ${u.weekly.claimed.includes(q.id) ? 'claimed' : `+${q.reward} ticket`}`)].join('\n'); }
function access(g, jid) { const u = user(g, jid); reset(u); return u; }
function names(results) { return results.map(x => `${x.reward.emoji || '🎁'} *${x.reward.name}* — ${x.rarity.emoji} ${x.rarity.name} · ${x.reward.type || 'Item'}${x.duplicate ? ' (duplicate → shard)' : ''}`).join('\n'); }
function command({ data, c, args, text, jid, send, saveData, owner, targetJid, onReward }) {
  const g = ensure(data); const u = access(g, jid); const out = (...args) => { saveData(); return send(...args); }; const target = targetJid || jid; const targetUser = access(g, target);
  if (c === 'gacha' && !args.length) { touch(u, 'open'); return out(`✦ *GACHA* ✦\n\n🎟️ Ticket: ${fmt(u.tickets)}\n💠 Shard: ${fmt(u.shards)}\n\n.summon — 1 Ticket\n.summon 10 — 10 Ticket\n.banner — Banner aktif\n.collection — Koleksi\n.dailyquest — Quest\n.dailylogin — Login reward\n.gachainfo — Rate & pity`); }
  if (c === 'banner') { touch(u, 'open'); return out(`✦ *GACHA BANNERS* ✦\n\n🎴 standard — ${g.banners.standard?.name || 'Standard Banner'} ✅\n🎉 event — ${g.banners.event?.name || 'Event Banner'} ${g.banners.event?.active ? '✅' : '🔒'}\n⏳ limited — ${g.banners.limited?.name || 'Limited Banner'} ${g.banners.limited?.active ? '✅' : '🔒'}\n\n.summon [standard|event|limited]\nSingle: 1 Ticket | Multi: 10 Ticket\nPity: Legendary 80 | Mythic 150 | Divine 300`); }
  if (c === 'gachainfo') return out(`✦ *GACHA INFO* ✦\n\n${RARITIES.map(x => `${x.emoji} ${x.name}: ${g.settings.rates?.find(r => r.id === x.id)?.rate ?? x.rate}%`).join('\n')}\n\nPity standard:\nLegendary ${g.settings.pityLegendary || 80}\nMythic ${g.settings.pityMythic || 150}\nDivine ${g.settings.pityDivine || 300}\n\nTicket terpisah dari RPG.`);
  if (c === 'summon') { const banner = ['standard', 'event', 'limited'].includes(args[0]) ? args.shift() : 'standard'; const n = args[0] === '10' ? 10 : 1; if (args[0] && !['1', '10'].includes(args[0])) return out('Format: `.summon [standard|event|limited] [10]`'); if (!g.banners[banner]?.active) return out(`❌ Banner ${banner} sedang tidak aktif.`); if (u.tickets < n) return out(`❌ Ticket kurang. Saldo: ${fmt(u.tickets)}/${n}`); if (Date.now() < u.cooldown) return out('⏳ Tunggu sebentar sebelum summon lagi.'); u.cooldown = Date.now() + 1200; u.tickets -= n; const result = []; try { for (let i = 0; i < n; i++) result.push(summonOne(g, u)); touch(u, 'summon', n); touch(u, 'newItems', result.filter(x => !x.duplicate).length); g.history.push(...result.map(x => ({ jid, banner, reward: x.reward.id, rarity: x.rarity.id, tickets: n, at: Date.now() }))); const linked = onReward ? result.filter(x => onReward({ ...x.reward, rarity: x.rarity.id })).length : 0; const top = result.some(x => ['legendary', 'mythic', 'divine'].includes(x.rarity.id)); const header = n === 10 ? `✦ *MULTI SUMMON x10* ✦` : '✦ *SUMMON RESULT* ✦'; return out(`${header}\n\n${names(result)}\n\n🎟️ Sisa Ticket: ${fmt(u.tickets)}\n💠 Shard: ${fmt(u.shards)}${linked ? `\n🎒 RPG Inventory: +${linked} item` : ''}\n📌 Pity: ${u.pity.standard}`); } catch (e) { u.tickets += n; throw e; } }
  if (c === 'dailyquest' || c === 'questprogress') return out(questView(u));
  if (c === 'claimquest') { reset(u); const daily = DAILY.find(q => (u.daily.progress[q.id] || 0) >= q.goal && !u.daily.claimed.includes(q.id)); const weekly = WEEKLY.find(q => (u.weekly.progress[q.id] || 0) >= q.goal && !u.weekly.claimed.includes(q.id)); const q = daily || weekly; if (!q) return out('❌ Belum ada quest selesai.'); const list = DAILY.includes(q) ? u.daily.claimed : u.weekly.claimed; list.push(q.id); ticketTx(g, jid, q.reward, `${DAILY.includes(q) ? 'daily' : 'weekly'} quest`); return out(`✅ Quest selesai: ${q.name}\n🎟️ +${q.reward} Ticket\nSaldo: ${fmt(u.tickets)}`); }
  if (c === 'dailylogin') { const today = dayKey(); if (u.streak.last === today) return out(`✅ Login hari ini sudah diklaim. Streak: ${u.streak.count} hari.`); const prev = new Date(`${u.streak.last}T00:00:00+07:00`).getTime(); const now = new Date(`${today}T00:00:00+07:00`).getTime(); u.streak.count = prev === now - 86400000 ? Math.min(7, u.streak.count + 1) : 1; u.streak.last = today; const reward = STREAK_REWARDS[u.streak.count - 1]; ticketTx(g, jid, reward, 'daily login'); u.stats.loginDays++; touch(u, 'login'); touch(u, 'loginDays'); return out(`✅ *DAILY LOGIN*\n🔥 Streak: ${u.streak.count} hari\n🎟️ +${reward} Ticket\nSaldo: ${fmt(u.tickets)}`); }
  if (c === 'gachaticket') return out(`🎟️ Ticket: ${fmt(targetUser.tickets)}\n💠 Shard: ${fmt(targetUser.shards)}`);
  if (c === 'givegachaticket') { if (!owner) return out('❌ Owner only.'); const n = Number([...args].reverse().find(x => /^@?\d+$/.test(x))?.replace(/^@/, '')); if (!Number.isSafeInteger(n) || n < 1 || n > 1000000) return out('❌ Jumlah harus bilangan bulat 1–1.000.000.'); const recipient = targetJid || jid; const balance = ticketTx(g, recipient, n, 'owner give', jid); const msg = `🎟️ *PEMBERIAN TICKET GACHA*\n\nStatus: Berhasil\nPenerima: @${recipient.split('@')[0]}\nTicket diberikan: ${fmt(n)}\nSaldo sebelumnya: ${fmt(balance - n)}\nSaldo sekarang: ${fmt(balance)}`; return recipient === jid ? out(msg) : out(msg, { mentions: [recipient] }); }
  if (c === 'gachaticketall') { if (!owner) return out('❌ Owner only.'); const rows = Object.values(g.users); return out(`✦ *GACHA TICKET STATS* ✦\n\nUser: ${rows.length}\nTotal Ticket: ${fmt(rows.reduce((n, x) => n + x.tickets, 0))}\nTotal Shard: ${fmt(rows.reduce((n, x) => n + x.shards, 0))}`); }
  if (c === 'gachaticketlog') { if (!owner) return out('❌ Owner only.'); const rows = g.transactions.slice(-10).reverse(); return out(`✦ *TICKET LOG* ✦\n\n${rows.map(x => `${new Date(x.at).toLocaleString('id-ID')}\n${x.reason}: ${x.recipient} +${x.amount} (${x.before}→${x.after})`).join('\n\n') || 'Belum ada transaksi.'}`); }
  if (c === 'collection') { touch(u, 'collection'); const filter = args[0]?.toLowerCase(); const rows = Object.entries(u.collection).filter(([id]) => !filter || REWARDS.find(x => x.id === id)?.rarity === filter).map(([id, n]) => { const x = REWARDS.find(y => y.id === id); const r = getRarity(x?.rarity); return `${x?.emoji || '🎁'} ${x?.name || id} — ${r.emoji} ${r.name} · ${x?.type || 'Item'} x${n}`; }); return out(`✦ *COLLECTION* ✦\n\n${rows.join('\n') || 'Belum ada koleksi.'}\n\nTotal jenis: ${rows.length}/${REWARDS.length}`); }
  if (c === 'shard') return out(`💠 Shard: ${fmt(u.shards)}\n\n.gachashop untuk daftar exchange.`);
  if (c === 'gachashop') return out('✦ *GACHA EXCHANGE* ✦\n\n• rare_wolf — 30 Shard\n• epic_dragon — 100 Shard\n• legendary_phoenix — 300 Shard\n\n.exchange ID');
  if (c === 'exchange') { const prices = { rare_wolf: 30, epic_dragon: 100, legendary_phoenix: 300 }; const k = args[0]; const price = prices[k]; const x = REWARDS.find(y => y.id === k); if (!x || u.shards < price) return out('❌ Item tidak tersedia atau Shard kurang.'); u.shards -= price; u.collection[k] = (u.collection[k] || 0) + 1; return out(`✅ Ditukar: ${x.name}\n💠 Sisa Shard: ${fmt(u.shards)}`); }
  if (c === 'gachahistory') { const rows = g.history.filter(x => x.jid === target).slice(-10).reverse(); return out(`✦ *GACHA HISTORY* ✦\n\n${rows.map(x => `${getRarity(x.rarity).emoji} ${REWARDS.find(y => y.id === x.reward)?.name || x.reward} — ${new Date(x.at).toLocaleString('id-ID')}`).join('\n') || 'Belum ada riwayat.'}`); }
  if (c === 'gachagift') { const n = Number(args[args.length - 1]); const recipient = targetJid; if (!recipient || !Number.isSafeInteger(n) || n < 1 || n > 1000000) return out('Format: .gachagift @user jumlah'); if (u.tickets < n) return out(`❌ Ticket kurang: ${fmt(u.tickets)}/${n}`); u.tickets -= n; ticketTx(g, recipient, n, 'user gift', jid); return out(`🎁 Gift berhasil. Penerima: @${recipient.split('@')[0]}\n🎟️ Ticket: ${fmt(n)}\nSaldo kamu: ${fmt(u.tickets)}`); }
  if (c === 'gachaachievement') { const rows = Object.values(g.users).filter(x => x.stats.summons >= 100 || Object.keys(x.collection).length >= 10).length; return out(`🏆 Achievement Gacha\n\n• Summon 100x: ${u.stats.summons >= 100 ? '✅' : '🔒'}\n• Koleksi 10 jenis: ${Object.keys(u.collection).length >= 10 ? '✅' : '🔒'}\n• Pemain berprestasi: ${rows}`); }
  if (c === 'gachatitle') return out(`🏷️ Title: ${u.stats.summons >= 100 ? 'Summoner Veteran' : Object.keys(u.collection).length >= 10 ? 'Collector' : 'Novice Summoner'}`);
  if (c === 'gachahistory') { const rows = g.history.filter(x => x.jid === target).slice(-10).reverse(); return out(`✦ *GACHA HISTORY* ✦\n\n${rows.map(x => `${getRarity(x.rarity).emoji} ${REWARDS.find(y => y.id === x.reward)?.name || x.reward} — ${new Date(x.at).toLocaleString('id-ID')}`).join('\n') || 'Belum ada riwayat.'}`); }
  if (c === 'gachaleaderboard' || c === 'gachacollector' || c === 'gachalucky') { const rows = Object.entries(g.users).sort((a, b) => c === 'gachacollector' ? Object.keys(b[1].collection).length - Object.keys(a[1].collection).length : c === 'gachalucky' ? b[1].stats.highest - a[1].stats.highest : b[1].stats.summons - a[1].stats.summons).slice(0, 10); return out(`✦ *GACHA LEADERBOARD* ✦\n\n${rows.map(([j, x], i) => `${i + 1}. ${j.split('@')[0]} — ${c === 'gachacollector' ? Object.keys(x.collection).length + ' koleksi' : c === 'gachalucky' ? getRarity(RARITIES[x.stats.highest]?.id).name : x.stats.summons + ' summon'}`).join('\n') || 'Belum ada data.'}`); }
  if (c === 'gachaevent') { if (!owner) return out('❌ Owner only.'); const type = ['event', 'limited'].includes(args[0]) ? args[0] : ''; const action = args[1]; if (!type || !['on', 'off'].includes(action)) return out('Format: .gachaevent event|limited on|off'); g.banners[type].active = action === 'on'; return out(`✅ ${g.banners[type].name}: ${action === 'on' ? 'aktif' : 'nonaktif'}`); }
  if (c === 'gachaadmin' || ['setdroprate', 'setpity'].includes(c)) { if (!owner) return out('❌ Owner only.'); if (c === 'setdroprate') { const r = g.settings.rates.find(x => x.id === args[0]); const rate = Number(args[1]); if (!r || !Number.isFinite(rate) || rate < 0) return out('Format: .setdroprate rarity persen'); r.rate = rate; return out(`✅ Rate ${r.id}: ${rate}%`); } if (c === 'setpity') { const key = args[0]; const n = Number(args[1]); if (!['pityLegendary', 'pityMythic', 'pityDivine'].includes(key) || !Number.isInteger(n) || n < 1) return out('Format: .setpity pityLegendary 80'); g.settings[key] = n; return out(`✅ ${key}: ${n}`); } return out('Admin: .setdroprate rarity persen | .setpity key angka | .gachaevent event on'); }
  return false;
}
module.exports = { command, ensure, REWARDS, RARITIES };
