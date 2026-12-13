import test from 'node:test'
import assert from 'node:assert/strict'
import { formatDate, readCase } from '../scripts/content.js'

const file = 'test.md'
const text = `---
published: true
title: "Test & test"
date: 2024-02-29
summary: "Summary"
church: "Church"
category: "Category"
state: "State"
---
**Text** and [link](https://example.org/).

<script>alert(1)</script>`

test('skips drafts, missing front matter and ambiguous publication flags', () => {
  assert.equal(readCase(file, 'Draft'), null)
  for (const flag of ['false', '"true"', '1', '']) {
    assert.equal(readCase(file, text.replace('true', flag)), null)
  }
})

test('reads case metadata', () => {
  const item = readCase(file, text)
  assert.equal(item.url, 'cases/test.html')
  assert.equal(item.title, 'Test & test')
  assert.equal(item.date, '2024-02-29')
  assert.equal(item.summary, 'Summary')
  assert.equal(item.church, 'Church')
  assert.equal(item.category, 'Category')
  assert.equal(item.state, 'State')
})

test('displays the same publication day in each language', () => {
  assert.equal(formatDate('2024-02-29', 'pt-BR'), '29 de fevereiro de 2024')
  assert.equal(formatDate('2024-02-29', 'en'), 'February 29, 2024')
  assert.equal(formatDate('2024-02-29', 'fr'), '29 février 2024')
  assert.equal(formatDate('2024-02-29', 'es'), '29 de febrero de 2024')
})

test('renders Markdown with CRLF line endings and escapes raw HTML', () => {
  const item = readCase(file, text.replaceAll('\n', '\r\n'))
  assert.match(item.html, /<strong>Text<\/strong>/)
  assert.match(item.html, /<a href="https:\/\/example.org\/">link<\/a>/)
  assert.doesNotMatch(item.html, /<script>/)
})

test('rejects invalid filenames and missing or invalid required fields', () => {
  assert.throws(() => readCase('Invalid.md', text), /filename/)
  assert.throws(() => readCase(file, text.replace('2024', '2023')), /publication date/)
  assert.throws(() => readCase(file, text.replace(/title:.*/, '')), /title/)
  assert.throws(() => readCase(file, text.split('**')[0]), /body/)
})

test('detects a dated import, but an explicit origin takes precedence', () => {
  const imported = text + '\n2. [Crimes na Igreja — registro de 29/02/2024](https://crimesnaigreja.com/noticias/example/)'
  const withOrigin = (source, origin) => source.replace('published: true', `published: true\norigin: "${origin}"`)
  assert.equal(readCase(file, imported).origin, 'Crimes na Igreja')
  assert.equal(readCase(file, withOrigin(imported, 'sacrodata')).origin, 'sacrodata')
  assert.equal(readCase(file, withOrigin(text, 'Crimes na Igreja')).origin, 'Crimes na Igreja')
  assert.equal(readCase(file, text + '\n[Crimes na Igreja](https://crimesnaigreja.com/)').origin, '')
  assert.throws(() => readCase(file, withOrigin(text, 'other')), /Invalid origin/)
})
