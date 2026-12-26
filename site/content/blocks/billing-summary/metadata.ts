import define from '@master/internal-site/utils/metadata'

export default define({
  title: 'Billing summary',
  description: 'The plan, its seats and usage, the renewal date and the latest invoices.',
  category: 'Billing blocks',
  order: 1,
  addedSections: { includes: '2026-12-10' },
  fileURL: import.meta.url
})
