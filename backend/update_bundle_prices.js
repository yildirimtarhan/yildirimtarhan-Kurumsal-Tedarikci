const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');
dns.setServers(['8.8.8.8', '8.8.4.4']);
require('dotenv').config();
const mongoose = require('mongoose');
const Package = require('./models/Package');
const Product = require('./models/Product');

async function updatePackagePrices() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Paket fiyatları güncelleniyor...');

  // Helper function to extract product names from features
  function extractProductNames(features) {
    const names = [];
    for (let f of features) {
      if (f.includes('Kurulum')) continue;
      
      // Handle the KEP rename mapping
      let searchName = f;
      if (f === 'KEP Paketi (Kurumsal)') {
        searchName = '1 Yıllık KEP Adresi';
      }
      // Remove text in parenthesis if it's descriptive, e.g. " (Serbest Meslek Makbuzu)"
      searchName = searchName.replace(/ \([^)]*Makbuzu[^)]*\)/i, '').trim();

      names.push(searchName);
    }
    return names;
  }

  const pkgs = await Package.find({ name: /Uyum/i });
  let updatedCount = 0;

  for (let pkg of pkgs) {
    const productNames = extractProductNames(pkg.features);
    let totalPrice = 0;
    let totalWholesale = 0;

    for (let pName of productNames) {
      const prod = await Product.findOne({ name: pName });
      if (prod) {
        totalPrice += prod.price || 0;
        totalWholesale += prod.wholesalePrice || (prod.price * 0.75);
      } else {
        console.warn(`Uyarı: '${pName}' ürünü veritabanında bulunamadı!`);
      }
    }

    if (totalPrice > 0) {
      // Optional: apply a slight bundle discount if desired? Let's just set the exact sum.
      // Usually bundles might have a 5-10% discount, but let's give the exact sum so there's no confusion,
      // or we can just apply a flat 5% discount. We'll just do the sum.
      
      const oldPrice = pkg.price;
      pkg.price = totalPrice;
      pkg.wholesalePrice = totalWholesale;
      
      // Let's update the KEP feature name just in case
      pkg.features = pkg.features.map(f => f === 'KEP Paketi (Kurumsal)' ? '1 Yıllık KEP Adresi' : f);
      
      await pkg.save();
      console.log(`Güncellendi: ${pkg.name} | Eski Fiyat: ${oldPrice} -> Yeni Fiyat: ${pkg.price}`);
      updatedCount++;
    }
  }

  console.log(`Toplam ${updatedCount} adet birleştirilmiş uyum paketi güncellendi.`);
  await mongoose.disconnect();
}

updatePackagePrices().catch(console.error);
