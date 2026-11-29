import define from '@master/internal-site/utils/metadata'

export default define({
  title: 'Heatmap chart',
  description: 'Plot a heatmap with one row per series and one column per label. Use cell intensity to spot busy hours or compare seasonal patterns across years.',
  category: 'Distribution',
  order: 3,
  fileURL: import.meta.url
})
