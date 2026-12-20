import define from '@master/internal-site/utils/metadata'

export default define({
  title: 'Notification inbox',
  description: 'Notifications in a page: all or unread, read one by one or all at once.',
  category: 'Conversation blocks',
  order: 14,
  addedSections: { loading: '2026-12-10', bell: '2026-11-25' },
  fileURL: import.meta.url
})
