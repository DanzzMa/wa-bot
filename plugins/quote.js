const quotes = [
  'Kesuksesan adalah hasil dari persiapan, kerja keras, dan belajar dari kegagalan. — Colin Powell',
  'Jangan takut gagal. Takutlah untuk tidak mencoba.',
  'Hidup ini singkat. Tersenyumlah selagi kamu masih punya gigi.',
  'Masa depan milik mereka yang percaya pada keindahan mimpi mereka. — Eleanor Roosevelt',
  'Kerja keras mengalahkan bakat ketika bakat tidak bekerja keras.',
  'Satu-satunya cara untuk melakukan pekerjaan hebat adalah mencintai apa yang kamu lakukan. — Steve Jobs',
  'Jangan menunggu. Waktu tidak akan pernah tepat.',
  'Orang yang kuat bukan yang tidak pernah jatuh, tapi yang selalu bangkit.',
  'Bermimpilah besar, mulai dari kecil, dan jangan pernah berhenti.',
  'Bukan seberapa keras kamu dipukul, tapi seberapa keras kamu bisa bangkit. — Rocky Balboa',
];

function handleQuote() {
  return `💬 ${quotes[Math.floor(Math.random() * quotes.length)]}`;
}

module.exports = { handleQuote };
