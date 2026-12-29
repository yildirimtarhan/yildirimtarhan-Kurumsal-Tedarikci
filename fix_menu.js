const fs = require('fs');
let code = fs.readFileSync('public/admin/admin-menu.js', 'utf8');

// The file has literal backslashes escaping backticks like \`
code = code.replace(/\\`/g, '`');

// It also has \$
code = code.replace(/\\\$/g, '$');

// It also has \\n
code = code.replace(/\\\\n/g, '\\n');

fs.writeFileSync('public/admin/admin-menu.js', code);
console.log('Fixed admin-menu.js');
