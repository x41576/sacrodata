import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const locales = ['pt-BR', 'en', 'es', 'fr']
const read = path => readFileSync(path, 'utf8')

test('all interface translations cover the Portuguese keys', () => {
  const keys = Object.keys(JSON.parse(read('content/pt-BR.json'))).sort()
  for (const locale of locales) {
    const labels = JSON.parse(read(`content/${locale}.json`))
    assert.deepEqual(Object.keys(labels).sort(), keys)
    for (const [key, value] of Object.entries(labels)) {
      assert.ok(value.trim(), `Missing ${locale} translation for ${key}`)
    }
  }
})

test('language links preserve the current page and drafts fall back to the original', t => {
  const dir = mkdtempSync(join(tmpdir(), 'sacrodata-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  for (const name of ['src', 'node_modules']) symlinkSync(resolve(name), join(dir, name), 'junction')
  const content = join(dir, 'content')
  const output = path => read(join(dir, 'dist', path))
  for (const locale of locales) {
    const folder = join(content, locale === 'pt-BR' ? '' : locale, 'cases')
    mkdirSync(folder, { recursive: true })
    copyFileSync(`content/${locale}.json`, join(content, locale + '.json'))
    const file = `---\npublished: ${locale !== 'fr'}\ntitle: Test ${locale}\ndate: 2024-02-29\n---\nBody ${locale}`
    const origin = locale === 'pt-BR' ? 'Crimes na Igreja' : 'sacrodata'
    writeFileSync(join(folder, 'test.md'), file.replace('title:', `origin: "${origin}"\ntitle:`))
  }
  writeFileSync(join(content, 'about.md'), 'Original')
  writeFileSync(join(content, 'fr/about.md'), 'Translation')
  copyFileSync('content/es/about.md', join(content, 'es/about.md'))
  writeFileSync(join(content, 'en/cases/extra.md'), read(join(content, 'en/cases/test.md')))
  execFileSync(process.execPath, [resolve('scripts/build.js')], { cwd: dir })

  for (const locale of locales) {
    const prefix = locale === 'pt-BR' ? '' : locale + '/'
    const index = output(prefix + 'index.html')
    const detail = output(prefix + 'cases/test.html')
    assert.ok(index.includes('data-origin="Crimes na Igreja"'))
    assert.ok(index.includes('Crimes na Igreja (1)</option>'))
    assert.ok(index.includes('sacrodata (0)</option>'))
    assert.ok(detail.includes('Crimes na Igreja</small>'))
    assert.equal(index.match(/id="case-test"/g)?.length, 1)
    assert.ok(detail.includes('class="back" href="../index.html#case-test"'))
    assert.ok(detail.includes('href="../index.html#case-test" aria-current="page"'))
    assert.ok(output(prefix + 'about.html').includes('class="back" href="index.html"'))
  }

  assert.match(output('index.html'), /<html lang="pt-BR">/)
  assert.match(output('en/index.html'), /<html lang="en">/)
  assert.match(output('fr/index.html'), /<html lang="fr">/)
  assert.match(output('es/index.html'), /<html lang="es">/)
  assert.match(output('es/about.html'), /class="prose" lang="es"/)
  assert.match(output('es/cases/test.html'), /Body es/)
  assert.match(output('fr/about.html'), /Translation/)
  assert.match(output('en/about.html'), /Original/)
  assert.match(output('en/cases/test.html'), /Body en/)
  assert.ok(!existsSync(join(dir, 'dist/en/cases/extra.html')))
  const fallback = output('fr/cases/test.html')
  assert.deepEqual([...fallback.matchAll(/<a [^>]*hreflang="([^"]+)"/g)].map(match => match[1]), locales)
  assert.match(fallback, /Body pt-BR/)
  assert.doesNotMatch(fallback, /Body fr/)
  assert.match(fallback, /class="notice"/)
  assert.match(fallback, /29 février 2024/)
  assert.ok(fallback.includes('href="../../cases/test.html" lang="pt-BR"'))
  assert.ok(fallback.includes('href="../../en/cases/test.html" lang="en"'))
  assert.ok(fallback.includes('href="../../es/cases/test.html" lang="es"'))
  assert.ok(fallback.includes('href="../../assets/site.css"'))
  assert.ok(fallback.includes('href="../../assets/favicon.svg"'))
  assert.equal(output('assets/favicon.svg'), read('src/favicon.svg'))
})
