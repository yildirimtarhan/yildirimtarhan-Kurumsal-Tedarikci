import { execSync } from 'child_process';
import readline from 'readline';

const SERVER_IP = '192.168.1.35';
const SERVER_USER = 'satis';
const SERVER_PATH = '~/tedarikci';

console.log('🚀 Sunucu Senkronizasyonu Başlıyor...');
console.log('Hedef Sunucu:', SERVER_IP);
console.log('--------------------------------------------------');

try {
  // 1. ADIM: Dosyaları kopyala (backend ve public)
  console.log('📁 1. Adım: Dosyalar sunucuya kopyalanıyor (Lütfen bekleyin...)');
  
  // Windows'ta scp kullanımı
  const scpCommand = `scp -r backend public ${SERVER_USER}@${SERVER_IP}:${SERVER_PATH}/`;
  execSync(scpCommand, { stdio: 'inherit' });
  
  console.log('✅ Dosyalar başarıyla aktarıldı!\n');

  // 2. ADIM: Sunucuda Docker'ı yeniden inşa et
  console.log('🐳 2. Adım: Sunucuda Docker konteyneri güncelleniyor (Build & Restart)...');
  
  const sshCommand = `ssh ${SERVER_USER}@${SERVER_IP} "cd ${SERVER_PATH} && docker-compose up -d --build"`;
  execSync(sshCommand, { stdio: 'inherit' });

  console.log('\n🎉 TEBRİKLER! Sistem başarıyla güncellendi ve yeniden başlatıldı.');
  console.log('🌍 Web siteniz şu an yayında ve en güncel kodlarla çalışıyor.');

} catch (error) {
  console.error('\n❌ SENKRONİZASYON HATASI:');
  console.error('İşlem sırasında bir hata oluştu. Lütfen bağlantınızı veya şifrenizi kontrol edin.');
  console.error(error.message);
}
