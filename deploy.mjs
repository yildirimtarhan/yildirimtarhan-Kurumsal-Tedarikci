import { Client } from 'ssh2';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';

// Şifre kaynak kodda DEĞİL: .env.deploy (gitignore'da) dosyasından okunur
dotenv.config({ path: '.env.deploy' });

const DEPLOY_BRANCH = 'main';
const SERVER_DIR = '/home/satis/tedarikci';

const CONFIG = {
  host: process.env.DEPLOY_HOST || '192.168.1.35',
  port: Number(process.env.DEPLOY_PORT || 22),
  username: process.env.DEPLOY_USER || 'satis',
  password: process.env.DEPLOY_PASSWORD,
};

if (!CONFIG.password) {
  console.error('❌ DEPLOY_PASSWORD bulunamadı. Proje kökünde .env.deploy dosyası oluşturun:\n   DEPLOY_PASSWORD=sifreniz');
  process.exit(1);
}

const sh = (cmd) => execSync(cmd, { encoding: 'utf8' }).trim();

const currentBranch = sh('git rev-parse --abbrev-ref HEAD');
if (currentBranch !== DEPLOY_BRANCH) {
  console.error(`❌ Deploy durduruldu: aktif dal "${currentBranch}". Deploy sadece "${DEPLOY_BRANCH}" dalından yapılır.`);
  process.exit(1);
}

const dirty = sh('git status --porcelain --untracked-files=no');
if (dirty) {
  console.error('❌ Deploy durduruldu: commit edilmemiş değişiklikler var:\n' + dirty + '\nÖnce commit edin.');
  process.exit(1);
}

console.log(`📤 GitHub'a push yapılıyor (${currentBranch})...`);
try {
  execSync('git push origin HEAD', { stdio: 'inherit' });
  console.log('✅ Push başarılı');
} catch (e) {
  console.error('❌ Push başarısız, deploy durduruldu.');
  process.exit(1);
}

console.log('📦 Git HEAD paketi oluşturuluyor...');
const tempArchive = path.join(process.cwd(), '.deploy_head.tar');
try {
  execSync(`git archive -o "${tempArchive}" HEAD`);
} catch (err) {
  console.error('Git archive hatası:', err.message);
  process.exit(1);
}

const conn = new Client();
conn.on('ready', () => {
  console.log('🚀 SSH Bağlandı. Kodlar sunucuya ve Docker konteynerine aktarılıyor...');

  const remoteCmd = `
    cat > /home/satis/tedarikci_deploy.tar &&
    mkdir -p ${SERVER_DIR} &&
    tar -xf /home/satis/tedarikci_deploy.tar -C ${SERVER_DIR}/ &&
    rm -f /home/satis/tedarikci_deploy.tar &&
    cd ${SERVER_DIR} &&
    docker rm -f tedarikci-web 2>/dev/null || true &&
    docker-compose up -d --build --remove-orphans web &&
    echo '✅ Hızlı deploy tamamlandı!'
  `;

  conn.exec(remoteCmd, (err, stream) => {
    if (err) {
      console.error('Exec hatası:', err);
      conn.end();
      if (fs.existsSync(tempArchive)) fs.unlinkSync(tempArchive);
      return;
    }

    stream.on('data', (data) => process.stdout.write(data.toString()));
    stream.stderr.on('data', (data) => process.stderr.write(data.toString()));
    stream.on('close', (code) => {
      console.log(`\nÇıkış kodu: ${code}`);
      conn.end();
      if (fs.existsSync(tempArchive)) fs.unlinkSync(tempArchive);
    });

    const fileStream = fs.createReadStream(tempArchive);
    fileStream.pipe(stream);
  });
}).on('error', (err) => {
  console.error('SSH Bağlantı hatası:', err.message);
  if (fs.existsSync(tempArchive)) fs.unlinkSync(tempArchive);
}).connect(CONFIG);
