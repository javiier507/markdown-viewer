import { marked } from 'marked'
import { markedHighlight } from 'marked-highlight'
import hljs from 'highlight.js'
import createDOMPurify from 'dompurify'

const purifier = createDOMPurify(window)
const localImageSources = new WeakMap()

purifier.addHook('uponSanitizeAttribute', (element, attribute) => {
  if (element.tagName !== 'IMG' || attribute.attrName !== 'src') return
  const source = attribute.attrValue.trim()
  if (/^(?:file:|[a-z]:(?:[\\/]|%5c))/i.test(source) ||
      (source && !/^(?:[a-z][a-z\d+.-]*:|\/\/|[?#])/i.test(source))) {
    localImageSources.set(element, source)
  }
})

marked.use(
  { gfm: true, breaks: false },
  markedHighlight({
    emptyLangClass: 'hljs',
    langPrefix: 'hljs language-',
    highlight(code, lang) {
      if (lang === 'mermaid') return hljs.highlight(code, { language: 'plaintext' }).value
      const language = hljs.getLanguage(lang) ? lang : 'plaintext'
      return hljs.highlight(code, { language, ignoreIllegals: true }).value
    },
  }),
)

export function renderMarkdown(text, resolveLocalImages = false) {
  if (!text) return ''
  // marked.parse() is synchronous here — no async extensions are configured
  const body = purifier.sanitize(marked.parse(text), {
    RETURN_DOM: true,
    FORBID_TAGS: ['form', 'button', 'textarea', 'select', 'option'],
    FORBID_ATTR: ['data-local-image'],
  })

  if (resolveLocalImages) {
    body.querySelectorAll('img').forEach((image) => {
      const source = localImageSources.get(image)
      if (!source) return
      image.removeAttribute('src')
      image.removeAttribute('srcset')
      image.setAttribute('data-local-image', source)
    })
  }

  body.querySelectorAll('a[href]').forEach((link) => {
    const href = link.getAttribute('href').trim()
    if (!/^(?:https?:\/\/|\/\/)/i.test(href)) return
    let url
    try {
      url = new URL(href.startsWith('//') ? `https:${href}` : href)
    } catch {
      return
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return
    link.setAttribute('href', url.href)
    link.setAttribute('target', '_blank')
    link.setAttribute('rel', 'noopener noreferrer')
  })

  const reserved = new Set([...body.querySelectorAll('[id], a[name]')]
    .flatMap((element) => [element.getAttribute('id'), element.getAttribute('name')])
    .filter(Boolean))
  body.querySelectorAll('h1, h2, h3, h4, h5, h6').forEach((heading) => {
    if (heading.id) return
    const base = heading.textContent.toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, '')
      .trim().replace(/\s+/g, '-') || 'section'
    let id = base
    let suffix = 0
    while (reserved.has(id)) id = `${base}-${++suffix}`
    heading.id = id
    reserved.add(id)
  })

  body.querySelectorAll('input').forEach((input) => {
    if (input.type !== 'checkbox' || input.parentElement?.tagName !== 'LI' || input.parentElement.firstElementChild !== input) {
      input.remove()
      return
    }

    const checked = input.checked
    for (const attribute of [...input.attributes]) input.removeAttribute(attribute.name)
    input.type = 'checkbox'
    input.disabled = true
    if (checked) input.setAttribute('checked', '')
  })

  body.querySelectorAll('table').forEach((table) => {
    const wrapper = document.createElement('div')
    wrapper.className = 'prose__table-scroll'
    wrapper.tabIndex = 0
    wrapper.setAttribute('role', 'region')
    wrapper.setAttribute('aria-label', 'Scrollable table')
    table.replaceWith(wrapper)
    wrapper.appendChild(table)
  })

  return body.innerHTML
}
