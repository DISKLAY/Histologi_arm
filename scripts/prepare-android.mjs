import {access, mkdir, readFile, rm, writeFile} from 'node:fs/promises'
import {dirname, join} from 'node:path'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const androidDir = join(root, 'android')
const appDir = join(androidDir, 'app')
function run(command, args) {
  const result = spawnSync(command, args, {cwd: root, stdio: 'inherit', shell: process.platform === 'win32'})
  if (result.status !== 0) throw new Error(`Command failed: ${command} ${args.join(' ')}`)
}

await access(join(root, 'dist', 'index.html')).catch(() => {
  throw new Error('Build the web app first with npm run build.')
})
await access(join(appDir, 'build.gradle')).catch(() => run('npx', ['cap', 'add', 'android']))

const config = await readFile(join(root, 'capacitor.config.ts'), 'utf8')
const appId = config.match(/appId:\s*'([^']+)'/)?.[1]
if (!appId) throw new Error('Could not read appId from capacitor.config.ts.')

const javaPath = join(appDir, 'src', 'main', 'java', ...appId.split('.'), 'MainActivity.java')
await mkdir(dirname(javaPath), {recursive: true})
await writeFile(javaPath, await readFile(join(root, 'android-template', 'MainActivity.java'), 'utf8'))
try { await rm(javaPath.replace(/MainActivity\.java$/, 'MainActivity.kt')) } catch {}

const gradlePath = join(appDir, 'build.gradle')
let gradle = await readFile(gradlePath, 'utf8')
if (!gradle.includes('androidx.webkit:webkit:1.18.0')) {
  if (!gradle.includes('dependencies {')) throw new Error('Android dependencies block was not found.')
  gradle = gradle.replace('dependencies {', "dependencies {\n    implementation 'androidx.webkit:webkit:1.18.0'")
  await writeFile(gradlePath, gradle)
}

const manifestPath = join(appDir, 'src', 'main', 'AndroidManifest.xml')
let manifest = await readFile(manifestPath, 'utf8')
manifest = manifest.replace(/\s*<uses-permission android:name="android.permission.INTERNET"\s*\/>\s*/g, '\n')
if (!manifest.includes('xmlns:tools=')) {
  manifest = manifest.replace('<manifest ', '<manifest xmlns:tools="http://schemas.android.com/tools" ')
}
if (!manifest.includes('tools:node="remove"')) {
  manifest = manifest.replace('<application', '<uses-permission android:name="android.permission.INTERNET" tools:node="remove" />\n    <application')
}
if (!manifest.includes('android:usesCleartextTraffic="false"')) {
  manifest = manifest.replace('<application', '<application android:usesCleartextTraffic="false"')
}
await writeFile(manifestPath, manifest)
console.log('Android wrapper prepared: embedded assets only; INTERNET permission removed.')
