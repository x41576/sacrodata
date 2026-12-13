import MarkdownIt from 'markdown-it'
import { parse } from 'yaml'

export const origins = ['Crimes na Igreja', 'sacrodata']

// Older imports identify their origin with a dated record in the sources.
const importedRecord = /\[Crimes na Igreja — registro de \d{2}\/\d{2}\/\d{4}\]\(https:\/\/crimesnaigreja\.com\/noticias\//

const markdown = new MarkdownIt({ html: false })
export const render = text => markdown.render(text)
export const escape = markdown.utils.escapeHtml
export const formatDate = (date, locale) => new Date(date).toLocaleDateString(locale, {
  dateStyle: 'long', timeZone: 'UTC'
})

export function readCase(filename, text) {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text)
  if (!frontmatter) return null
  const fields = parse(frontmatter[1])
  if (fields?.published !== true) return null

  const fail = reason => { throw new Error(`${filename}: ${reason}`) }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*\.md$/.test(filename)) {
    fail('Use lowercase ASCII letters, digits and hyphens in the filename.')
  }
  for (const key of ['title', 'summary', 'church', 'category', 'state', 'date', 'origin']) {
    if (fields[key] != null && typeof fields[key] !== 'string') fail(`The ${key} field must be a string.`)
    fields[key] = fields[key]?.trim() || ''
  }
  const body = text.slice(frontmatter[0].length).trim()
  if (!fields.title || !body) fail('A title and body are required.')
  if (fields.origin && !origins.includes(fields.origin)) {
    fail(`Invalid origin. Expected one of ${origins.join(', ')}.`)
  }
  if (!fields.origin && importedRecord.test(body)) fields.origin = 'Crimes na Igreja'

  const date = new Date(fields.date)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.date) || isNaN(date) || !date.toISOString().startsWith(fields.date)) {
    fail('Enter a valid publication date in YYYY-MM-DD format.')
  }
  return {
    ...fields,
    filename,
    url: 'cases/' + filename.replace(/\.md$/, '.html'),
    html: render(body)
  }
}
