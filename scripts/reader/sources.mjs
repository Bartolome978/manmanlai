// Where articles come from: one small adapter per source, plus page extraction.
// Picked in research/interest-reader/report.md for readability and reliable access.

import { Readability } from '@mozilla/readability'
import { JSDOM, VirtualConsole } from 'jsdom'

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36',
}

export async function get(url) {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(25000) })
  if (!res.ok) throw new Error(`${res.status} for ${url}`)
  return res.text()
}

// Links from an RSS feed's <item>s
async function fromFeed(url) {
  const xml = await get(url)
  return [...xml.matchAll(/<item>[\s\S]*?<link>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)/g)].map((m) =>
    m[1].replace(/&amp;/g, '&'),
  )
}

// Article links found on a list page
async function fromPage(url, pattern, base = '') {
  const html = await get(url)
  return [...new Set([...html.matchAll(pattern)].map((m) => (m[0].startsWith('http') ? m[0] : base + m[0])))]
}

export const SOURCES = {
  bbc: {
    name: 'BBC 中文',
    // The feed links to /trad; the same article in simplified characters is at /simp.
    links: async () =>
      (await fromFeed('https://feeds.bbci.co.uk/zhongwen/simp/rss.xml'))
        .filter((l) => l.includes('/articles/'))
        .map((l) => l.split('?')[0].replace(/\/trad$/, '/simp')),
  },
  sspai: { name: '少数派', links: () => fromFeed('https://sspai.com/feed') },
  thepaper_fin: {
    name: '澎湃 财经',
    links: () => fromPage('https://www.thepaper.cn/channel_25951', /newsDetail_forward_\d+/g, 'https://www.thepaper.cn/'),
  },
  thepaper_life: {
    name: '澎湃 生活',
    links: () => fromPage('https://www.thepaper.cn/channel_25953', /newsDetail_forward_\d+/g, 'https://www.thepaper.cn/'),
    // This channel mixes theatre, film and city life with sport and cars; skip the last two.
    skipTitle: /体坛|足球|篮球|英超|中超|欧冠|NBA|F1|赛季|联赛|汽车|车型|新车/,
  },
}

// Copyright lines, bylines and the like, removed before scoring
const BOILER = /©|版权|违反上述声明|少数派为你呈现|Author|责任编辑|本网将追究|原标题|图片来源|来源：|发布时间：|文章出自|^- \+1|图像来源|^Published|最近更新|分钟阅读|BBC News 中文|点击订阅|关注我们/

// Fetches a page and returns { title, published, paragraphs } with boilerplate removed.
export async function extract(url) {
  const html = await get(url)
  const dom = new JSDOM(html, { url, virtualConsole: new VirtualConsole() })
  const doc = dom.window.document
  const published =
    doc.querySelector('meta[property="article:published_time"]')?.content ||
    doc.querySelector('time[datetime]')?.getAttribute('datetime') ||
    null
  const article = new Readability(doc).parse()
  if (!article) return null
  const body = new JSDOM(article.content).window.document
  const paragraphs = [...body.querySelectorAll('p, h2, h3, li')]
    .map((p) => p.textContent.replace(/\s+/g, ' ').trim())
    .filter((p) => /[一-鿿]/.test(p) && !BOILER.test(p))
  const title = (article.title || '').replace(/\s*[-|_｜]\s*(少数派|澎湃新闻|BBC News 中文).*$/, '').trim()
  // Drop a repeated headline and short caption-like lines at the top
  while (paragraphs.length && (title.includes(paragraphs[0]) || paragraphs[0].length < 12)) paragraphs.shift()
  return { title, published, paragraphs }
}
