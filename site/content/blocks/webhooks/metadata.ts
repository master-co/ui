import define from '@master/internal-site/utils/metadata'

export default define({
  title: 'Webhooks',
  description: 'The addresses a workspace calls when something happens: which ones answer, the latest deliveries with status and time, what was sent and what came back, and a way to send again.',
  category: 'Application blocks',
  order: 45,
  added: '2026-12-25',
  fileURL: import.meta.url
})
