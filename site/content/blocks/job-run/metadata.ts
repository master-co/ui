import define from '@master/internal-site/utils/metadata'

export default define({
  title: 'Job run',
  description: 'One run of a pipeline by stage and job: what passed, what failed, what never started because of it and how long each took, with the failed job to run again.',
  category: 'Application blocks',
  order: 42,
  added: '2026-12-25',
  fileURL: import.meta.url
})
