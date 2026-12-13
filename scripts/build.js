import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { escape, formatDate, origins, readCase, render } from './content.js'

const read = path => readFileSync(path, 'utf8')
const write = (path, html) => writeFileSync('dist/' + path, html)

function template(path, labels, values) {
  return read(path).replace(/{{([\w:-]+)}}/g, (_, name) => {
    if (name.startsWith('icon:')) {
      const icon = name === 'icon:github'
        ? 'src/mark-github-16.svg'
        : `node_modules/lucide-static/icons/${name.slice(5)}.svg`
      return read(icon).replace('<svg', '<svg aria-hidden="true"')
    }
    const value = name.startsWith('text:') ? labels[name.slice(5)] : values[name]
    if (value == null) throw new Error(`Missing template value "${name}" in ${path}`)
    return value
  })
}

function metadata(item) {
  const tags = [item.category, item.church, item.state].filter(Boolean).map(escape)
  return `<div class="meta"><time lang="${item.locale}" datetime="${item.date}">${item.dateLabel}</time><small lang="${item.locale}">${item.originLabel} ${escape(item.origin)}</small>${
    tags.map(tag => `<span>${tag}</span>`).join('')
  }</div>`
}

function archiveHref(item) {
  return item ? `../index.html#${item.anchor}` : 'index.html'
}

function card(item) {
  return `<article id="${item.anchor}" tabindex="-1" lang="${item.language}" data-origin="${escape(item.origin)}" data-category="${escape(item.category)}" data-state="${escape(item.state)}" data-year="${item.date.slice(0, 4)}">
    ${metadata(item)}
    <h2><a href="${item.url}">${escape(item.title)}</a></h2>
    ${item.summary ? `<p>${escape(item.summary)}</p>` : ''}
  </article>`
}

function copyAssets() {
  mkdirSync('dist/assets', { recursive: true })
  for (const file of ['site.js', 'site.css', 'favicon.svg', 'octicons-LICENSE.txt']) {
    copyFileSync('src/' + file, 'dist/assets/' + file)
  }
  for (const font of ['dm-sans', 'newsreader']) {
    const dir = 'node_modules/@fontsource-variable/' + font
    copyFileSync(`${dir}/files/${font}-latin-standard-normal.woff2`, `dist/assets/${font}.woff2`)
    copyFileSync(dir + '/LICENSE', `dist/assets/${font}-LICENSE.txt`)
  }
  copyFileSync('node_modules/lucide-static/LICENSE', 'dist/assets/lucide-LICENSE.txt')
}

const defaultLocale = 'pt-BR'
const locales = [defaultLocale, 'en', 'es', 'fr']

function loadLanguage(locale) {
  const strings = JSON.parse(read(`content/${locale}.json`))
  return {
    locale,
    prefix: locale === defaultLocale ? '' : locale + '/',
    labels: Object.fromEntries(Object.entries(strings).map(([key, value]) => [key, escape(value)]))
  }
}

function buildLanguage(language, languages, originals) {
  const { locale, prefix, labels } = language
  const pages = { index: labels.archive, about: labels.about }
  const output = 'dist/' + prefix
  mkdirSync(output + 'cases', { recursive: true })

  function page(path, active, title, content, item) {
    const summary = item?.summary ? escape(item.summary) : labels.description
    const base = item ? '../' : ''
    const root = base + (prefix ? '../' : '')
    const nav = Object.entries(pages).map(([key, label]) =>
      `<a href="${key === 'index' ? archiveHref(item) : base + key + '.html'}"${key === active ? ' aria-current="page"' : ''}>${label}</a>`
    ).join('\n')
    const languageLinks = languages.map(other =>
      `<a href="${root}${other.prefix}${path}" lang="${other.locale}" hreflang="${other.locale}"${other === language ? ' aria-current="page"' : ''}>${other.labels.language}</a>`
    ).join('\n')
    const alternates = languages.map(other =>
      `<link rel="alternate" hreflang="${other.locale}" href="${root}${other.prefix}${path}">`
    ).concat(`<link rel="alternate" hreflang="x-default" href="${root}${path}">`).join('\n  ')
    write(prefix + path, template('src/layout.html', labels, {
      locale, code: locale.slice(0, 2).toUpperCase(), alternates, languageLinks,
      title, summary, root, base, nav, content
    }))
  }

  function article(title, html, language, item) {
    const fallback = language !== locale
    return `<article class="page">
      <a class="back" href="${archiveHref(item)}">← ${labels.backToArchive}</a>
      <h1 lang="${item ? language : locale}">${title}</h1>
      ${item ? metadata(item) : ''}
      ${fallback ? `<p class="notice">${labels.originalLanguage}</p>` : ''}
      <div class="prose" lang="${language}">${html || `<p>${labels.pendingPage}</p>`}</div>
    </article>`
  }

  const cases = originals.map(original => {
    const path = `content/${prefix}cases/${original.filename}`
    const translation = prefix && existsSync(path) && readCase(original.filename, read(path))
    const item = translation || original
    return {
      ...item,
      anchor: 'case-' + original.filename.replace(/\.md$/, ''),
      language: translation ? locale : defaultLocale,
      locale,
      origin: original.origin || labels.unknownOrigin,
      originLabel: labels.originLabel,
      date: original.date,
      dateLabel: formatDate(original.date, locale)
    }
  })

  const counts = new Map(origins.map(origin => [origin, 0]))
  for (const { origin } of cases) counts.set(origin, (counts.get(origin) || 0) + 1)
  const index = template('src/index.html', labels, {
    originOptions: [...counts].map(([origin, count]) =>
      `<option value="${escape(origin)}">${escape(origin)} (${count})</option>`
    ).join(''),
    arches: Array.from({ length: 30 }, (_, i) => `<i style="--i:${i}"></i>`).join(''),
    total: cases.length ? `${cases.length} ${cases.length === 1 ? labels.caseSingular : labels.casePlural}` : labels.zeroCases,
    cases: cases.map(card).join('\n'),
    hidden: cases.length ? 'hidden' : ''
  })

  page('index.html', 'index', labels.archiveTitle, index)

  const aboutPath = `content/${prefix}about.md`
  const localAbout = existsSync(aboutPath) && read(aboutPath).trim()
  const about = localAbout || read('content/about.md').trim()
  const aboutLanguage = about && !localAbout ? defaultLocale : locale
  page('about.html', 'about', labels.about, article(labels.about, render(about), aboutLanguage))

  for (const item of cases) {
    const title = escape(item.title)
    const content = article(title, item.html, item.language, item)
    page(item.url, 'index', title, content, item)
  }
}

export function build() {
  const languages = locales.map(loadLanguage)
  const originals = readdirSync('content/cases')
    .filter(name => name.endsWith('.md'))
    .map(name => readCase(name, read('content/cases/' + name)))
    .filter(Boolean)
    .sort((a, b) => b.date.localeCompare(a.date))

  rmSync('dist', { recursive: true, force: true })
  copyAssets()
  for (const language of languages) buildLanguage(language, languages, originals)
  console.log(`Built site in dist/ (${originals.length} cases, ${languages.length} languages).`)
}

if (import.meta.main) build()
