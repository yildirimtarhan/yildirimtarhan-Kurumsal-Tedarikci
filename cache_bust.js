const fs = require('fs');
const path = require('path');

const publicDir = path.join(__dirname, 'public');

function processDir(dir) {
    const files = fs.readdirSync(dir);
    for (const file of files) {
        const fullPath = path.join(dir, file);
        if (fs.statSync(fullPath).isDirectory()) {
            if (file !== 'admin') { // ignore admin for now, or include it
                processDir(fullPath);
            }
        } else if (fullPath.endsWith('.html')) {
            let content = fs.readFileSync(fullPath, 'utf8');
            if (content.includes('css/style.css"') || content.includes("css/style.css'")) {
                content = content.replace(/css\/style\.css["']/g, 'css/style.css?v=2"');
                fs.writeFileSync(fullPath, content);
                console.log('Updated', file);
            }
        }
    }
}

processDir(publicDir);
