const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

const providersDir = path.join(__dirname, 'providers');
const files = fs.readdirSync(providersDir).filter(f => f.endsWith('.js'));

console.log(`Transpiling ${files.length} provider files for Nuvio Hermes compatibility...`);

files.forEach(file => {
  const filePath = path.join(providersDir, file);
  const code = fs.readFileSync(filePath, 'utf8');

  try {
    const result = esbuild.transformSync(code, {
      loader: 'js',
      format: 'cjs',
      target: 'es2016',
      platform: 'neutral'
    });
    fs.writeFileSync(filePath, result.code, 'utf8');
    console.log(`✅ ${file} successfully transpiled!`);
  } catch (err) {
    console.error(`❌ Error transpiling ${file}:`, err.message);
  }
});
