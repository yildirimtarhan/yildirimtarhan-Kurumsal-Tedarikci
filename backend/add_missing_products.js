const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');
dns.setServers(['8.8.8.8', '8.8.4.4']);
require('dotenv').config();
const mongoose = require('mongoose');
const Product = require('./models/Product');
const { v4: uuidv4 } = require('uuid');

async function seedMissingProducts() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Veritabanına bağlanıldı, eksik ürünler kontrol ediliyor...');

  // 1) KEP Paketleri
  // KEP Paketi (Kurumsal) isimli olanı 1 Yıllık yapalım.
  const kep1 = await Product.findOne({ name: /KEP Paketi \(Kurumsal\)/i });
  if (kep1) {
    kep1.name = '1 Yıllık KEP Adresi';
    await kep1.save();
    console.log('Mevcut KEP paketi "1 Yıllık KEP Adresi" olarak güncellendi.');
  }

  const missingProducts = [
    {
      name: '2 Yıllık KEP Adresi',
      category: 'KEP Paketleri',
      price: 1969,
      wholesalePrice: 1575, // 1969 - 394
      kdvDahil: false,
      kdvOrani: 20,
      description: '2 Yıllık KEP Adresi Hizmeti',
      sku: 'KEP-2Y',
      barcode: 'KEP-2Y-' + Date.now(),
      stock: 9999
    },
    {
      name: '3 Yıllık KEP Adresi',
      category: 'KEP Paketleri',
      price: 2210,
      wholesalePrice: 1768, // 2210 - 442
      kdvDahil: false,
      kdvOrani: 20,
      description: '3 Yıllık KEP Adresi Hizmeti',
      sku: 'KEP-3Y',
      barcode: 'KEP-3Y-' + Date.now(),
      stock: 9999
    },
    {
      name: '1 GB e-Defter Saklama',
      category: 'E-Defter Paketleri',
      price: 450,
      wholesalePrice: 337, // 450 - 113
      kdvDahil: false,
      kdvOrani: 20,
      description: '1 GB e-Defter Saklama Hizmeti',
      sku: 'EDEF-SAK-1GB',
      barcode: 'EDEF-SAK-1GB-' + Date.now(),
      stock: 9999
    },
    {
      name: '5 GB e-Defter Saklama',
      category: 'E-Defter Paketleri',
      price: 950,
      wholesalePrice: 712, // 950 - 238
      kdvDahil: false,
      kdvOrani: 20,
      description: '5 GB e-Defter Saklama Hizmeti',
      sku: 'EDEF-SAK-5GB',
      barcode: 'EDEF-SAK-5GB-' + Date.now(),
      stock: 9999
    },
    {
      name: '10 GB e-Defter Saklama',
      category: 'E-Defter Paketleri',
      price: 1750,
      wholesalePrice: 1312, // 1750 - 438
      kdvDahil: false,
      kdvOrani: 20,
      description: '10 GB e-Defter Saklama Hizmeti',
      sku: 'EDEF-SAK-10GB',
      barcode: 'EDEF-SAK-10GB-' + Date.now(),
      stock: 9999
    }
  ];

  for (const item of missingProducts) {
    const existing = await Product.findOne({ name: item.name });
    if (!existing) {
      await Product.create(item);
      console.log(`Yeni ürün eklendi: ${item.name}`);
    } else {
      console.log(`Ürün zaten mevcut: ${item.name}`);
    }
  }

  await mongoose.disconnect();
}

seedMissingProducts().catch(console.error);
