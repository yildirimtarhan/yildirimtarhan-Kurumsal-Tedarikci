const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');
dns.setServers(['8.8.8.8', '8.8.4.4']);
require('dotenv').config();
const mongoose = require('mongoose');
const Product = require('./models/Product');
const Package = require('./models/Package');

const updates = [
  // E-Fatura / E-Arşiv / E-İrsaliye / E-Defter / E-SMM / E-MM (Kontör — Bayi %35 İndirimli)
  { regex: /\b100 Kontör/i, price: 399, margin: 140 },
  { regex: /\b250 Kontör/i, price: 699, margin: 245 },
  { regex: /\b500 Kontör/i, price: 1190, margin: 416 },
  { regex: /\b1\.?000 Kontör/i, price: 1990, margin: 696 },
  { regex: /\b2\.?000 Kontör/i, price: 3490, margin: 1221 },
  { regex: /\b3\.?000 Kontör/i, price: 4790, margin: 1676 },
  { regex: /\b5\.?000 Kontör/i, price: 6490, margin: 2271 },
  { regex: /\b10\.?000 Kontör/i, price: 10990, margin: 3846 },

  // E-İmza
  { regex: /e-İmza.*1 Yıllık/i, price: 1791, margin: 448 },
  { regex: /e-İmza.*2 Yıllık/i, price: 3083, margin: 771 },
  { regex: /e-İmza.*3 Yıllık/i, price: 3541, margin: 885 },

  // KEP
  { regex: /KEP.*1 Yıllık/i, price: 1520, margin: 304 },
  { regex: /KEP.*2 Yıllık/i, price: 1969, margin: 394 },
  { regex: /KEP.*3 Yıllık/i, price: 2210, margin: 442 },
  { regex: /KEP Paketi \(Kurumsal\)/i, price: 1520, margin: 304 }, // As a fallback for 1 year

  // Mali Mühür (Bayi %12 İndirimli)
  { regex: /Mali Mühür \(Yeni/i, price: 5990, margin: 719 },
  
  // Arkİmza e-Mühür
  { regex: /Arkİmza.*e-Mühür 1 Yıllık/i, price: 1450, margin: 290 },
  { regex: /Arkİmza.*e-Mühür 2 Yıllık/i, price: 2450, margin: 490 },
  { regex: /Arkİmza.*e-Mühür 3 Yıllık/i, price: 3450, margin: 690 },

  // E-Defter Saklama
  { regex: /1 GB e-Defter Saklama/i, price: 450, margin: 113 },
  { regex: /5 GB e-Defter Saklama/i, price: 950, margin: 238 },
  { regex: /10 GB e-Defter Saklama/i, price: 1750, margin: 438 },
];

async function run() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Veritabanına bağlanıldı. Güncellemeler başlatılıyor...');

  const products = await Product.find({});
  let updatedCount = 0;

  for (let p of products) {
    let matched = false;
    for (let u of updates) {
      if (u.regex.test(p.name)) {
        p.price = u.price;
        p.wholesalePrice = u.price - u.margin;
        await p.save();
        console.log(`Güncellendi: (Ürün) ${p.name} -> Fiyat: ${p.price}, Bayi: ${p.wholesalePrice}`);
        matched = true;
        updatedCount++;
        break; // Stop checking other regexes
      }
    }
  }

  const packages = await Package.find({});
  for (let p of packages) {
    let matched = false;
    for (let u of updates) {
      if (u.regex.test(p.name)) {
        p.price = u.price;
        p.wholesalePrice = u.price - u.margin;
        await p.save();
        console.log(`Güncellendi: (Paket) ${p.name} -> Fiyat: ${p.price}, Bayi: ${p.wholesalePrice}`);
        matched = true;
        updatedCount++;
        break;
      }
    }
  }

  console.log(`Toplam ${updatedCount} kayıt güncellendi.`);
  await mongoose.disconnect();
}

run().catch(console.error);
