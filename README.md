# manmanlai
慢慢来 is my personal solution to track my progress in Chinese and stay accountable with my language learning objectives. The final product will include flaschards, practice exercises, Chinese culture and Chinese media content

## Textbook texts (personal use only)

The official HSK 5 textbook texts are for the owner's personal use only. They must not be used if the app ever becomes a marketed product.

This repository is public, so the texts are not in it. To read your own copy, put it in `src/data/local/textbook.js` (git ignores that folder):

```js
export default [
  // lesson is a deck id from src/data/decks.js; glossary is optional
  { lesson: 'hsk5-l1', paragraphs: ['…', '…'], glossary: { 词: ['cí', '中文意思', 'English'] } },
]
```

Words are matched against the flashcard words, the story's glossary and your own `glossary`. Words with no meaning listed there show as plain text, without a popup. A build made on a computer with this file contains the texts, so do not publish that build.
