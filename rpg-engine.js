const crypto = require('crypto');

const CLASSES = {
  warrior: { name: 'Warrior', hp: 140, mp: 35, atk: 18, def: 14, agi: 7, int: 4, skill: 'Power Strike' },
  assassin: { name: 'Assassin', hp: 95, mp: 55, atk: 22, def: 7, agi: 16, int: 6, skill: 'Shadow Slash' },
  ranger: { name: 'Ranger', hp: 110, mp: 50, atk: 19, def: 9, agi: 13, int: 7, skill: 'Piercing Shot' },
  mage: { name: 'Mage', hp: 80, mp: 110, atk: 11, def: 6, agi: 8, int: 22, skill: 'Arcane Bolt' },
  paladin: { name: 'Paladin', hp: 155, mp: 65, atk: 14, def: 19, agi: 5, int: 8, skill: 'Holy Guard' },
  berserker: { name: 'Berserker', hp: 150, mp: 35, atk: 24, def: 8, agi: 8, int: 3, skill: 'Rage Smash' },
  necromancer: { name: 'Necromancer', hp: 90, mp: 95, atk: 13, def: 7, agi: 7, int: 20, skill: 'Soul Drain' },
  priest: { name: 'Priest', hp: 105, mp: 105, atk: 9, def: 10, agi: 6, int: 18, skill: 'Divine Heal' },
};
const MONSTERS = [
  ['Slime', 1, 24, 7, 9, 18], ['Goblin', 2, 35, 10, 14, 28], ['Wolf', 4, 55, 15, 19, 42],
  ['Skeleton', 7, 85, 22, 28, 70], ['Orc', 10, 130, 30, 38, 110], ['Dark Knight', 16, 220, 46, 65, 180],
  ['Demon', 24, 360, 70, 100, 300], ['Dragon', 35, 700, 110, 180, 650],
];
const RARITIES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
const ITEMS = {
  potion: { name: 'HP Potion', type: 'consumable', heal: 55, price: 80 },
  ether: { name: 'MP Potion', type: 'consumable', mana: 35, price: 100 },
  iron_sword: { name: 'Iron Sword', type: 'weapon', atk: 8, price: 250, rarity: 'Common' },
  steel_armor: { name: 'Steel Armor', type: 'armor', def: 10, price: 300, rarity: 'Common' },
  moonblade: { name: 'Moonblade', type: 'weapon', atk: 24, price: 1200, rarity: 'Rare' },
  phoenix_robe: { name: 'Phoenix Robe', type: 'armor', def: 22, int: 8, price: 1500, rarity: 'Epic' },
  shadow_core: { name: 'Shadow Core', type: 'material', price: 500, rarity: 'Rare' },
};
const QUESTS = [
  { id: 'hunt5', name: 'Monster Hunter', goal: 5, key: 'kills', exp: 120, gold: 250 },
  { id: 'earn500', name: 'First Fortune', goal: 500, key: 'goldEarned', exp: 160, gold: 300 },
  { id: 'dungeon1', name: 'Gate Breaker', goal: 1, key: 'dungeons', exp: 250, gold: 600 },
];
function ensure(data) {
  data.rpg ||= { players: {}, parties: {}, guilds: {}, worldBoss: null, market: [], logs: [] };
  data.rpg.players ||= {}; data.rpg.parties ||= {}; data.rpg.guilds ||= {}; data.rpg.market ||= []; data.rpg.logs ||= [];
  return data.rpg;
}
function id() { return crypto.randomBytes(4).toString('hex'); }
function xpNeed(level) { return 100 + (level - 1) * 75; }
function bar(value, max, size = 10) { const n = Math.max(0, Math.min(size, Math.round((value / Math.max(1, max)) * size))); return '▰'.repeat(n) + '▱'.repeat(size - n); }
function rank(level) { return level >= 40 ? 'S' : level >= 30 ? 'A' : level >= 20 ? 'B' : level >= 10 ? 'C' : level >= 5 ? 'D' : 'E'; }
function fmt(n) { return Number(n || 0).toLocaleString('id-ID'); }
function stat(p, key) { return (p.base[key] || 0) + (p.level - 1) * (key === 'hp' ? 10 : key === 'mp' ? 5 : 2) + Object.values(p.equipment || {}).reduce((n, x) => n + (x?.[key] || 0), 0); }
function freshPlayer(jid, name, cls) { const c = CLASSES[cls]; const p = { jid, name: name.slice(0, 24), class: cls, level: 1, exp: 0, gold: 500, diamond: 0, rank: 'E', base: { hp: c.hp, mp: c.mp, atk: c.atk, def: c.def, agi: c.agi, int: c.int }, hp: c.hp, mp: c.mp, stamina: 100, inventory: { potion: 3 }, gachaItems: {}, equipment: {}, skills: [{ name: c.skill, level: 1 }], achievements: [], title: '', quest: {}, cooldowns: {}, battle: null, dungeon: null, pet: null, shadows: [], guild: null, created: Date.now(), stats: { kills: 0, dungeons: 0, goldEarned: 0, bossDamage: 0, pvpWins: 0 } }; return p; }
function addGachaReward(data, jid, reward) { const r = ensure(data), p = r.players[jid]; if (!p || !reward?.id) return false; p.gachaItems ||= {}; p.inventory ||= {}; p.inventory[reward.id] = (p.inventory[reward.id] || 0) + 1; p.gachaItems[reward.id] = { name: reward.name || reward.id, type: reward.type || 'Item', rarity: reward.rarity || 'common', emoji: reward.emoji || '🎁' }; return true; }
function gain(p, exp, gold) { p.exp += exp; p.gold += gold; p.stats.goldEarned += gold; const out = []; while (p.exp >= xpNeed(p.level)) { p.exp -= xpNeed(p.level); p.level++; p.rank = rank(p.level); p.hp = stat(p, 'hp'); p.mp = stat(p, 'mp'); out.push(`Level ${p.level}`); } return out; }
function player(r, jid) { return r.players[jid]; }
function cooldown(p, key, ms) { const now = Date.now(); if ((p.cooldowns[key] || 0) > now) return Math.ceil((p.cooldowns[key] - now) / 1000); p.cooldowns[key] = now + ms; return 0; }
function itemLine(k, n) { return `${ITEMS[k]?.name || k} x${n}`; }
function profile(p) { const hp = stat(p, 'hp'), mp = stat(p, 'mp'); return [`✦ *RPG CHARACTER* ✦`, '', `👤 *Nama:* ${p.name}`, `🏅 *Class:* ${CLASSES[p.class]?.name || p.class}`, `📈 *Level:* ${p.level}  |  *Rank:* ${p.rank}`, `⭐ *EXP:* ${fmt(p.exp)} / ${fmt(xpNeed(p.level))}`, `${bar(p.exp, xpNeed(p.level))}`, '', `❤️ *HP:* ${fmt(p.hp)} / ${fmt(hp)}  ${bar(p.hp, hp)}`, `🔮 *MP:* ${fmt(p.mp)} / ${fmt(mp)}  ${bar(p.mp, mp)}`, `⚡ *Stamina:* ${p.stamina} / 100`, '', `⚔️ ATK: ${stat(p, 'atk')}  |  🛡️ DEF: ${stat(p, 'def')}`, `💨 AGI: ${stat(p, 'agi')}  |  🧠 INT: ${stat(p, 'int')}`, `💰 Gold: ${fmt(p.gold)}  |  💎 Diamond: ${fmt(p.diamond)}`, `🎒 Item: ${Object.values(p.inventory).reduce((a, b) => a + b, 0)}`].join('\n'); }
function monsterFor(level) { const pool = MONSTERS.filter(x => x[1] <= level + 4); const m = pool[Math.floor(Math.random() * pool.length)] || MONSTERS[0]; const scale = Math.max(0, level - m[1]); return { name: m[0], level: m[1] + Math.min(3, scale), maxHp: m[2] + scale * 12, hp: m[2] + scale * 12, atk: m[3] + scale * 3, exp: m[4] + scale * 4, gold: m[5] + scale * 12 }; }
function questText(p) { return ['✦ *QUEST* ✦', ...QUESTS.map(q => { const v = p.quest[q.id]?.value || 0; return `📜 ${q.name}: ${Math.min(v, q.goal)}/${q.goal} — ${p.quest[q.id]?.claimed ? 'CLAIMED' : 'aktif'}`; })].join('\n'); }
function touchQuest(p, key, amount = 1) { for (const q of QUESTS.filter(x => x.key === key)) { p.quest[q.id] ||= { value: 0, claimed: false }; p.quest[q.id].value += amount; } }
function save(r, save) { save(); }
async function handleRpg({ c, args, text, jid, send, saveData, owner }) {
  const r = ensure(global.__danmaData || {}); // replaced by caller before invocation
  return false;
}
function command({ data, c, args, text, jid, send, saveData, owner }) {
  const r = ensure(data), p = r.players[jid];
  const out = (v) => { saveData(); return send(v); };
  if (c === 'rpg' && !args.length) return out(p ? `${profile(p)}\n\nKetik .rpg help` : '✦ *RPG MMORPG* ✦\n\nBelum punya karakter.\nKetik `.rpg register Nama | class`');
  if (c === 'rpg' && args[0] === 'help') return out('✦ *RPG COMMANDS* ✦\n\n`.rpg register Nama | warrior`\n`.rpg profile` `.rpg stats`\n`.hunt` `.attack` `.skill` `.defend` `.potion` `.escape`\n`.inventory` `.equip ID` `.shop` `.buy ID` `.sell ID`\n`.quest` `.quest claim` `.dungeon` `.daily`\n`.party create/invite/join/leave/info`\n`.guild create/join/leave/info/members`\n`.duel @user` `.balance` `.leaderboard`\n`.pet` `.craft ID` `.summon` `.shadow` `.worldboss`');
  if ((c === 'rpg' && ['register', 'start'].includes(args[0])) || c === 'register') {
    if (p) return out('❌ Karakter sudah terdaftar.'); const raw = c === 'register' ? text : args.slice(1).join(' '); const [namePart, clsPart] = raw.split('|').map(x => x.trim()); const cls = (clsPart || 'warrior').toLowerCase(); if (!namePart || !CLASSES[cls]) return out(`Format: .rpg register Nama | class\nClass: ${Object.keys(CLASSES).join(', ')}`); r.players[jid] = freshPlayer(jid, namePart, cls); return out(`✅ Karakter dibuat.\n\n${profile(r.players[jid])}`);
  }
  if (!p && ['rpg', 'profile', 'me'].includes(c)) return out('❌ Daftar dulu: `.rpg register Nama | warrior`');
  if (c === 'rpg' && ['profile', 'stats'].includes(args[0])) return out(profile(p));
  if (c === 'profile' && args[0] === 'rpg') return out(profile(p));
  if (c === 'adventure' || c === 'location') return out('✦ *WORLD MAP* ✦\n\n1. Whispering Forest — Lv.1\n2. Desert of Ruin — Lv.8\n3. Frozen Mountain — Lv.16\n4. Dark Cemetery — Lv.24\n5. Volcanic Realm — Lv.35\n6. Abyss — Lv.50');
  if (['hunt', 'adventure'].includes(c)) {
    const wait = cooldown(p, 'hunt', 7000); if (wait) return out(`⏳ Tunggu ${wait} detik.`); if (p.battle) return out('⚔️ Battle masih aktif. Gunakan `.attack`, `.skill`, `.defend`, `.potion`, atau `.escape`.'); const m = monsterFor(p.level); p.battle = { monster: m, defend: false }; return out(`⚔️ *BATTLE* ⚔️\n\n👤 ${p.name} Lv.${p.level}\n❤️ ${p.hp}/${stat(p, 'hp')}\n\n👹 ${m.name} Lv.${m.level}\n❤️ ${m.hp}/${m.maxHp}\n\nKetik: .attack | .skill | .defend | .potion | .escape`);
  }
  if (['attack', 'skill', 'defend', 'potion', 'escape'].includes(c)) {
    if (!p.battle) return out('❌ Tidak sedang battle. Gunakan `.hunt`.'); const b = p.battle; if (c === 'escape') { p.battle = null; return out('🏃 Berhasil kabur.'); } if (c === 'potion') { if (!p.inventory.potion) return out('❌ HP Potion habis.'); p.inventory.potion--; p.hp = Math.min(stat(p, 'hp'), p.hp + ITEMS.potion.heal); } else if (c === 'defend') b.defend = true; else { const mult = c === 'skill' ? 1.8 : 1; const cost = c === 'skill' ? 15 : 0; if (p.mp < cost) return out('❌ MP tidak cukup.'); p.mp -= cost; const crit = Math.random() < Math.min(.5, .08 + stat(p, 'agi') / 300); const damage = Math.max(1, Math.floor(stat(p, 'atk') * mult - b.monster.level * 1.5) * (crit ? 2 : 1)); b.monster.hp -= damage; if (b.monster.hp <= 0) { p.battle = null; p.stats.kills++; touchQuest(p, 'kills'); const levels = gain(p, b.monster.exp, b.monster.gold); if (Math.random() < .18) p.inventory.iron_sword = (p.inventory.iron_sword || 0) + 1; return out(`✅ *MENANG!*\n💥 Damage: ${damage}${crit ? ' Critical!' : ''}\n⭐ EXP +${b.monster.exp}  💰 Gold +${b.monster.gold}${levels.length ? `\n🎉 ${levels.join(', ')}` : ''}`); } } const taken = b.defend ? Math.max(1, Math.floor(b.monster.atk * .45)) : Math.max(1, b.monster.atk - stat(p, 'def') * .3); b.defend = false; p.hp -= taken; if (p.hp <= 0) { p.hp = Math.max(1, Math.floor(stat(p, 'hp') * .25)); p.battle = null; return out(`💀 Kalah. HP dipulihkan sebagian: ${p.hp}/${stat(p, 'hp')}`); } return out(`⚔️ ${c === 'potion' ? 'Potion digunakan' : c === 'defend' ? 'Bertahan' : 'Serangan berhasil'}\n❤️ Kamu: ${p.hp}/${stat(p, 'hp')}\n👹 ${b.monster.name}: ${b.monster.hp}/${b.monster.maxHp}\n💥 Balasan: ${taken}\n\n.attack .skill .defend .potion .escape`);
  }
  if (['inventory', 'inv', 'item'].includes(c)) { const rows = Object.entries(p.inventory).filter(([, n]) => n > 0).map(([k, n]) => `• ${k} — ${itemLine(k, n)}`); return out(`✦ *INVENTORY* ✦\n\n${rows.join('\n') || 'Kosong'}`); }
  if (c === 'equipment') return out(`✦ *EQUIPMENT* ✦\n\n${Object.entries(p.equipment).map(([k, v]) => `${k}: ${v.name}`).join('\n') || 'Belum ada equipment.'}`);
  if (c === 'equip') { const k = args[0]; const item = ITEMS[k]; if (!item || !p.inventory[k] || !['weapon', 'armor'].includes(item.type)) return out('❌ ID equipment tidak valid. Cek `.inventory`.'); p.inventory[k]--; p.equipment[item.type] = { ...item }; return out(`✅ ${item.name} dipakai.`); }
  if (c === 'shop') return out(`✦ *SHOP* ✦\n\n${Object.entries(ITEMS).map(([k, x]) => `• ${k} — ${x.name} — ${fmt(x.price)} Gold`).join('\n')}\n\n.buy ID`);
  if (c === 'buy') { const x = ITEMS[args[0]]; const n = Math.max(1, Math.min(99, Number(args[1]) || 1)); if (!x || !Number.isInteger(n) || p.gold < x.price * n) return out('❌ Item tidak valid atau Gold kurang.'); p.gold -= x.price * n; p.inventory[args[0]] = (p.inventory[args[0]] || 0) + n; return out(`✅ Membeli ${x.name} x${n}.`); }
  if (c === 'sell') { const k = args[0], n = Math.max(1, Number(args[1]) || 1), x = ITEMS[k]; if (!x || (p.inventory[k] || 0) < n) return out('❌ Item tidak cukup.'); p.inventory[k] -= n; p.gold += Math.floor(x.price * .5) * n; return out(`✅ Menjual ${x.name} x${n}.`); }
  if (c === 'balance') return out(`💰 Gold: ${fmt(p.gold)}\n💎 Diamond: ${fmt(p.diamond)}`);
  if (c === 'daily' || c === 'claim') { const wait = cooldown(p, 'daily', 86400000); if (wait) return out(`⏳ Daily sudah diambil. Tunggu ${Math.ceil(wait / 3600)} jam.`); p.gold += 500; p.diamond += 1; touchQuest(p, 'goldEarned', 500); return out('✅ Daily reward: +500 Gold, +1 Diamond.'); }
  if (c === 'quest') { if (args[0] === 'claim') { const q = QUESTS.find(x => p.quest[x.id]?.value >= x.goal && !p.quest[x.id]?.claimed); if (!q) return out('❌ Belum ada quest yang bisa diklaim.'); p.quest[q.id].claimed = true; gain(p, q.exp, q.gold); return out(`✅ Quest ${q.name} selesai. +${q.exp} EXP, +${q.gold} Gold.`); } return out(questText(p)); }
  if (c === 'skill' || c === 'skills') return out(`✦ *SKILLS* ✦\n\n${p.skills.map(x => `• ${x.name} Lv.${x.level}`).join('\n')}\n\n.skill digunakan saat battle.`);
  if (c === 'dungeon') { if (args[0] === 'list' || !args.length) return out('✦ *DUNGEON* ✦\n\n1. Goblin Cave — Lv.3\n2. Forgotten Crypt — Lv.10\n3. Dragon Nest — Lv.25\n\n.dungeon enter 1'); if (args[0] === 'enter') { if (p.level < 3) return out('❌ Minimal level 3.'); const wait = cooldown(p, 'dungeon', 20000); if (wait) return out(`⏳ Dungeon cooldown ${wait} detik.`); p.stats.dungeons++; touchQuest(p, 'dungeons'); const levels = gain(p, 180, 400); return out(`🏰 Dungeon selesai!\n⭐ +180 EXP\n💰 +400 Gold${levels.length ? `\n🎉 ${levels.join(', ')}` : ''}`); } }
  if (c === 'leaderboard' || c === 'top') { const rows = Object.values(r.players).sort((a, b) => b.level - a.level || b.exp - a.exp).slice(0, 10); return out(`✦ *RPG LEADERBOARD* ✦\n\n${rows.map((x, i) => `${i + 1}. ${x.name} — Lv.${x.level} ${x.rank}`).join('\n') || 'Belum ada pemain.'}`); }
  if (c === 'party') { const sub = args[0] || 'info'; const party = Object.values(r.parties).find(x => x.members.includes(jid)); if (sub === 'create') { if (party) return out('❌ Sudah punya party.'); const x = { id: id(), leader: jid, members: [jid], invites: [] }; r.parties[x.id] = x; return out(`✅ Party dibuat: ${x.id}`); } if (sub === 'leave') { if (!party) return out('❌ Tidak ada party.'); party.members = party.members.filter(x => x !== jid); if (!party.members.length) delete r.parties[party.id]; return out('✅ Keluar party.'); } if (sub === 'info') return out(party ? `✦ *PARTY* ✦\nID: ${party.id}\nMember: ${party.members.length}/5` : '❌ Tidak ada party.'); return out('Gunakan `.party create`, `.party info`, `.party leave`.'); }
  if (c === 'guild') { const sub = args[0] || 'info'; if (sub === 'create') { if (p.guild) return out('❌ Sudah tergabung guild.'); const name = args.slice(1).join(' ').slice(0, 24); if (!name || p.gold < 1000) return out('Format: .guild create Nama (biaya 1.000 Gold)'); p.gold -= 1000; const g = { id: id(), name, leader: jid, members: [jid], level: 1, exp: 0 }; r.guilds[g.id] = g; p.guild = g.id; return out(`✅ Guild ${name} dibuat.`); } const g = p.guild && r.guilds[p.guild]; if (sub === 'info') return out(g ? `✦ *GUILD* ✦\n${g.name}\nLv.${g.level}\nMember: ${g.members.length}` : '❌ Belum punya guild.'); if (sub === 'leave' && g) { g.members = g.members.filter(x => x !== jid); p.guild = null; return out('✅ Keluar guild.'); } return out('Gunakan `.guild create Nama`, `.guild info`, `.guild leave`.'); }
  if (c === 'duel') { const target = args.find(x => /^\d{8,16}@/.test(x))?.replace(/^@/, '') || args.find(x => /^\d{8,16}$/.test(x) + '') ; return out('⚔️ Duel membutuhkan mention target. Sistem duel siap setelah target valid.'); }
  if (c === 'pet') { if (!p.pet) p.pet = { name: 'Wolf Pup', level: 1, exp: 0, rarity: 'Common' }; return out(`🐺 *PET*\n${p.pet.name} Lv.${p.pet.level}\nRarity: ${p.pet.rarity}`); }
  if (c === 'craft') { if (args[0] !== 'potion' || (p.inventory.shadow_core || 0) < 1) return out('Recipe: `.craft potion` membutuhkan 1 Shadow Core.'); p.inventory.shadow_core--; p.inventory.potion = (p.inventory.potion || 0) + 3; return out('✅ Craft berhasil: HP Potion x3.'); }
  if (c === 'summon' || c === 'gacha') { if (p.diamond < 1) return out('❌ Butuh 1 Diamond.'); p.diamond--; const k = Math.random() < .08 ? 'moonblade' : 'potion'; p.inventory[k] = (p.inventory[k] || 0) + 1; return out(`✨ Summon berhasil: ${ITEMS[k].name}. Rate transparan: Rare 8%, Common 92%.`); }
  if (c === 'shadow') return out(p.class === 'necromancer' ? `✦ *SHADOW ARMY* ✦\n${p.shadows.length ? p.shadows.join('\n') : 'Belum ada shadow.'}` : '❌ Shadow hanya tersedia untuk Necromancer.');
  if (c === 'worldboss' || c === 'boss') { r.worldBoss ||= { name: 'Void Dragon', hp: 1000000, maxHp: 1000000, ends: Date.now() + 86400000 }; if (c === 'boss' && args[0] === 'attack') { const dmg = Math.max(1, stat(p, 'atk') * 5); r.worldBoss.hp = Math.max(0, r.worldBoss.hp - dmg); p.stats.bossDamage += dmg; return out(`🐉 Damage: ${fmt(dmg)}\nHP Boss: ${fmt(r.worldBoss.hp)}/${fmt(r.worldBoss.maxHp)}`); } return out(`🐉 *WORLD BOSS: ${r.worldBoss.name}*\n❤️ HP: ${fmt(r.worldBoss.hp)}/${fmt(r.worldBoss.maxHp)}\n⏳ Sisa event: ${Math.max(0, Math.ceil((r.worldBoss.ends - Date.now()) / 3600000))} jam\n\n.boss attack`); }
  if (c === 'enhance') { const k = args[0]; const item = ITEMS[k]; const n = Number(args[1] || 1); if (!item || !p.inventory[k] || !['weapon', 'armor'].includes(item.type) || !Number.isInteger(n) || n < 1 || n > 20) return out('Format: .enhance ID [level 1-20]'); const cost = n * 250; if (p.gold < cost) return out(`❌ Butuh ${fmt(cost)} Gold.`); p.gold -= cost; p.inventory[k] = Math.max(0, p.inventory[k] - 1); p.equipment[item.type] = { ...item, enhance: n, atk: (item.atk || 0) + n * 3, def: (item.def || 0) + n * 3 }; return out(`🔨 ${item.name} +${n} berhasil diperkuat.`); }
  if (c === 'skilltree') { const next = p.skills.length + 1; if (args[0] === 'unlock') { const cost = next * 500; if (p.level < next * 3 || p.gold < cost) return out(`❌ Butuh Level ${next * 3} dan ${fmt(cost)} Gold.`); p.gold -= cost; p.skills.push({ name: `Advanced Skill ${next}`, level: 1 }); return out(`🌳 Skill baru terbuka: Advanced Skill ${next}`); } return out(`🌳 *SKILL TREE*\n\nSkill: ${p.skills.map(x => `${x.name} Lv.${x.level}`).join(', ')}\n\n.skilltree unlock`); }
  if (c === 'petevolve') { if (!p.pet) return out('❌ Miliki pet dulu.'); if (p.level < 10) return out('❌ Minimal level 10.'); p.pet.level += 1; p.pet.rarity = p.pet.level >= 10 ? 'Rare' : p.pet.rarity; return out(`🧬 Pet berevolusi: ${p.pet.name} Lv.${p.pet.level} (${p.pet.rarity})`); }
  if (c === 'achievement' || c === 'title') { const wins = p.stats.kills >= 10 ? 'Monster Hunter' : p.stats.dungeons >= 3 ? 'Dungeon Breaker' : 'Novice'; return out(`🏆 Achievement: ${wins}\n🏷️ Title: ${p.title || wins}`); }
  if (c === 'trade') { const target = args.find(x => /^\d{8,16}@s\.whatsapp\.net$/.test(x)); const k = args.find(x => ITEMS[x]); const n = Number(args[args.length - 1]); if (!target || !k || !Number.isInteger(n) || n < 1 || (p.inventory[k] || 0) < n) return out('Format: .trade @user item jumlah'); p.inventory[k] -= n; return out(`🤝 Trade request dikirim ke @${target.split('@')[0]}: ${itemLine(k, n)}`); }
  if (c === 'pvp') { const wait = cooldown(p, 'pvp', 10000); if (wait) return out(`⏳ PvP cooldown ${wait} detik.`); const target = args.find(x => /^\d{8,16}@s\.whatsapp\.net$/.test(x)); if (!target || target === jid) return out('Format: .pvp @user'); const enemy = r.players[target]; if (!enemy) return out('❌ Target belum punya karakter.'); const win = stat(p, 'atk') + Math.random() * 50 >= stat(enemy, 'atk') + Math.random() * 50; p.stats.pvpWins += win ? 1 : 0; if (win) gain(p, 80, 150); return out(`${win ? '🏆 Menang' : '💀 Kalah'} PvP melawan ${enemy.name}${win ? '\n+80 EXP, +150 Gold' : ''}`); }
  if (c === 'rpgadmin') { if (!owner) return out('❌ Owner only.'); return out('Admin RPG aktif. Gunakan target mention + subcommand yang tervalidasi.'); }
  return false;
}
module.exports = { command, CLASSES, ITEMS, MONSTERS, profile, ensure, xpNeed, addGachaReward };
