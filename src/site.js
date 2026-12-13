const $ = selector => document.querySelector(selector)
const root = document.documentElement
const theme = $('.theme')
const menu = $('.menu')
const languages = $('.languages')

function toggle(button, open = button.getAttribute('aria-expanded') !== 'true') {
  button.setAttribute('aria-expanded', String(open))
  return open
}

function updateThemeLabel() {
  const dark = root.dataset.theme === 'dark'
  theme.title = dark ? theme.dataset.lightLabel : theme.dataset.darkLabel
  theme.setAttribute('aria-label', theme.title)
}

theme.hidden = false
updateThemeLabel()
theme.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
  try { localStorage.setItem('theme', root.dataset.theme) } catch {}
  updateThemeLabel()
})

menu.addEventListener('click', () => toggle(menu))
document.addEventListener('click', event => {
  if (!event.target.closest('.menu, #nav')) toggle(menu, false)
  if (!languages.contains(event.target)) languages.open = false
})
document.addEventListener('focusin', event => {
  if (!event.target.closest('.menu, #nav')) toggle(menu, false)
  if (!languages.contains(event.target)) languages.open = false
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && languages.open) {
    languages.open = false
    languages.querySelector('summary').focus()
  }
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    toggle(menu, false)
    menu.focus()
  }
})

function normalize(value) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

function isPlainClick(event) {
  return !event.defaultPrevented && event.button === 0 &&
    !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey
}

function setupCaseReturn() {
  const back = $('.back')
  const archiveLink = $('#nav [aria-current]')
  if (!back || back.href !== archiveLink?.href) return

  function returnToArchive(event) {
    if (!isPlainClick(event) || history.length < 2) return

    // Skip same-page anchors, such as "Back to top", but never leave the site.
    const navigation = window.navigation
    const entries = navigation?.entries()
    const current = navigation?.currentEntry?.index
    let steps = 1
    while (entries?.[current - steps]?.url?.split('#')[0] === location.href.split('#')[0]) steps++
    const from = entries?.[current - steps]?.url || document.referrer
    if (!from || (!entries && location.hash)) return
    const previous = new URL(from)
    const archive = new URL(back.href)
    if (previous.origin !== archive.origin ||
        ![archive.pathname, new URL('.', archive).pathname].includes(previous.pathname)) return

    event.preventDefault()
    history.go(-steps)
  }

  back.addEventListener('click', returnToArchive)
  archiveLink.addEventListener('click', returnToArchive)
}

function setupArchive() {
  const form = $('#search-form')
  const search = $('#query')
  const clear = $('#clear-search')
  const panel = $('#filters')
  const filters = [...panel.querySelectorAll('select')]
  const reset = panel.querySelector('button')
  const trigger = $('.filters-button')
  const filterLabel = trigger.querySelector('span')
  const filterText = filterLabel.textContent
  const total = $('#total')
  const collator = new Intl.Collator(root.lang)
  const list = $('#cases')
  const order = $('#order')
  const placeholder = search.placeholder
  const compact = matchMedia('(max-width: 560px)')
  function sizePlaceholder() {
    search.placeholder = compact.matches ? search.getAttribute('aria-label') : placeholder
  }
  compact.addEventListener('change', sizePlaceholder)
  sizePlaceholder()
  const cards = [...list.children].map(element => ({
    element,
    text: normalize([...element.querySelectorAll('time, .meta span, h2, p')].map(node => node.textContent).join(' ')),
    title: element.querySelector('h2').textContent,
    date: element.querySelector('time').dateTime
  }))

  for (const filter of filters) {
    if (filter.options.length > 1) continue
    const values = cards.map(card => card.element.dataset[filter.name]).filter(Boolean)
    const options = [...new Set(values)].sort(collator.compare)
    if (filter.name === 'year') options.reverse()
    for (const value of options) filter.add(new Option(value, value))
    filter.disabled = !options.length
  }

  function update() {
    const query = normalize(search.value.trim())
    const active = filters.filter(filter => filter.value)
    let count = 0
    for (const { element, text } of cards) {
      const matches = active.every(filter => element.dataset[filter.name] === filter.value)
      element.hidden = !(matches && text.includes(query))
      if (!element.hidden) count++
    }
    total.textContent = count ? `${count} ${count === 1 ? total.dataset.singular : total.dataset.plural}` : total.dataset.zero
    const searching = Boolean(query || active.length)
    $('#empty').hidden = Boolean(count || searching)
    $('#no-results').hidden = Boolean(count || !searching)
    clear.hidden = !search.value
    reset.disabled = !active.length
    filterLabel.textContent = active.length ? `${filterText} (${active.length})` : filterText
  }

  function sort() {
    cards.sort((a, b) => {
      if (order.value === 'title') return collator.compare(a.title, b.title)
      return order.value === 'oldest' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)
    })
    list.replaceChildren(...cards.map(card => card.element))
  }

  trigger.addEventListener('click', () => { panel.hidden = !toggle(trigger) })
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      trigger.click()
      trigger.focus()
    }
  })
  reset.addEventListener('click', () => {
    for (const filter of filters) filter.value = ''
    update()
  })
  form.addEventListener('submit', event => event.preventDefault())
  form.addEventListener('input', update)
  $('#no-results .reset').addEventListener('click', () => {
    form.reset()
    search.focus()
    update()
  })
  clear.addEventListener('click', () => {
    search.value = ''
    search.focus()
    update()
  })
  document.addEventListener('keydown', event => {
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey &&
        !event.target.matches('input, select, textarea')) {
      event.preventDefault()
      toggle(menu, false)
      search.focus()
    }
  })
  order.addEventListener('change', sort)
  const views = document.querySelectorAll('button[data-view]')
  function setView(view) {
    list.dataset.view = view
    for (const button of views) button.setAttribute('aria-pressed', String(button.dataset.view === view))
  }
  for (const button of views) {
    button.addEventListener('click', () => setView(button.dataset.view))
  }

  list.addEventListener('click', event => {
    const link = event.target.closest('a')
    if (!link || !isPlainClick(event)) return
    const archive = {
      href: link.href,
      offset: link.getBoundingClientRect().top,
      scrollY: window.scrollY,
      query: search.value,
      filters: Object.fromEntries(new FormData(form)),
      expanded: !panel.hidden,
      order: order.value,
      view: list.dataset.view || 'grid'
    }
    history.replaceState({ ...history.state, archive }, '')
  })

  const saved = history.state?.archive
  if (saved) {
    search.value = saved.query
    for (const filter of filters) filter.value = saved.filters[filter.name] || ''
    panel.hidden = !toggle(trigger, saved.expanded)
    order.value = saved.order
    setView(saved.view)
  }

  $('search').hidden = false
  $('.tools').hidden = false
  sort()
  update()

  window.addEventListener('pageshow', async () => {
    const position = history.state?.archive
    if (!position) return
    // Wait for the final line wrapping before measuring the original case.
    await document.fonts.ready
    const link = [...list.querySelectorAll('a')].find(link => link.href === position.href)
    const top = link?.getClientRects().length
      ? window.scrollY + link.getBoundingClientRect().top - position.offset
      : position.scrollY
    window.scrollTo({ top, behavior: 'instant' })
  })
}

if ($('#search-form')) setupArchive()
else setupCaseReturn()
