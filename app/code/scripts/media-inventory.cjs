const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const root = path.resolve(__dirname, '../public')
const sources = {music:'music-sync.mts',sounds:'sounds-sync.mts',kits:'kits-sync.cjs',splash:'splash-render.mts'}
const rows = []
function walk(dir) {
  for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
    const file = path.join(dir,entry.name)
    if(entry.isSymbolicLink()) throw Error('Review linked asset '+entry.name)
    if(entry.isDirectory()) { walk(file); continue }
    if(!/\.(wav|ogg|webm|mp4|jpe?g|svg|png|woff2?|ttf|webp|gif)$/i.test(file)) continue
    const name = path.relative(root,file).split(path.sep).join('/')
    const source = name==='splash/run.ogg'?'splash-music.mts':sources[name.split('/')[0]]
    const bytes=fs.readFileSync(file)
    if(name==='survival/refugio.webp'){
      rows.push({name,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length,trace:'Survival / refugio.png',origin:'Studio / OpenAI ImageGen',rights:'Original AI-assisted illustration for Studio'})
      continue
    }
    rows.push({name,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length,trace:source||null,origin:'Studio / Core',rights:'Project owner confirms original work produced with Core'})
  }
}
walk(root)
process.stdout.write(JSON.stringify(rows.sort((a,b)=>a.name.localeCompare(b.name)),null,2)+'\n')
