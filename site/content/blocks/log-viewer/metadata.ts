import define from '@master/internal-site/utils/metadata'

export default define({
  title: 'Log viewer',
  description: 'The log of a build that failed, open at its first error, with a level filter, a search, a way from one error to the next and a line to copy.',
  category: 'Developer blocks',
  order: 7,
  added: '2026-12-25',
  fileURL: import.meta.url
})
