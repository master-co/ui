/**
 * The words of one page of a product, in English and in the languages it is translated into.
 *
 * A line has `en`, where it stands, and what an example of it looks like (`sample`). A line that was changed keeps the
 * words from before in `was`: a translation in `outdated` was written for those. A button says how wide it is, in
 * pixels. A line with a number has one sentence for each plural form, under the names that `Intl.PluralRules` gives.
 */
export const deployments = {
  title: 'Deployments page',
  lines: [
    { id: 'title', where: 'Title of the page', en: 'Deployments' },
    { id: 'kept', where: 'Under the title', en: 'Previews are deleted 30 days after the branch is merged.', was: 'Previews are deleted 14 days after the last deployment.', changed: { by: 'Po-han Chen', on: '2026-12-23' } },
    { id: 'today', where: 'Beside the title', en: { one: '{count} deployment today', other: '{count} deployments today' }, sample: { '{count}': 5 } },
    { id: 'canceled', where: 'In the list, on a deployment that was stopped', en: 'Canceled by {name}', was: 'Cancelled by {name}', changed: { by: 'Kenta Nakamura', on: '2026-12-22' }, sample: { '{name}': 'Mei-ling' } },
    { id: 'files', where: 'In the list, under a deployment', en: '{count} files changed since {date}', sample: { '{count}': 8, '{date}': '2026-12-18' } },
    { id: 'redeploy', where: 'A button in the list', width: 120, en: 'Redeploy' },
    { id: 'confirm', where: 'Title of the question before a deployment', en: 'Deploy {branch} to production?', sample: { '{branch}': 'main' } },
    { id: 'stopped', where: 'Message when a build fails', en: 'The build stopped. Your visitors still see the last version.' },
    { id: 'copied', where: 'Message after an address is copied', en: 'Address copied' },
    { id: 'empty', where: 'In place of the list, when it is empty', en: 'Nothing has been deployed yet.' },
  ],
  languages: [
    {
      id: 'ja', name: '日本語', english: 'Japanese', outdated: ['kept', 'canceled'],
      // Somebody else has this line open: what they have written so far, and who they are.
      writing: { empty: { by: 'Haruto Takahashi', words: 'まだ' } },
      lines: {
        title: 'デプロイ',
        kept: 'プレビューは最後のデプロイから14日後に削除されます。',
        today: { other: '今日のデプロイ：{count}件' },
        canceled: '{name}さんがキャンセルしました',
        files: '{date}以降にファイルが変更されました',
        redeploy: 'もう一度デプロイ',
        confirm: '{branch}を本番環境にデプロイしますか？',
        stopped: 'ビルドが停止しました。訪問者には引き続き前のバージョンが表示されます。',
        copied: 'アドレスをコピーしました',
      },
    },
    {
      id: 'zh-Hant', name: '繁體中文', english: 'Traditional Chinese', outdated: ['kept'],
      lines: {
        title: '部署',
        kept: '預覽會在最後一次部署的 14 天後刪除。',
        today: { other: '今天部署了 {count} 次' },
        canceled: '已由 {name} 取消',
        files: '自 {date}以來變更了 {count} 個檔案',
        redeploy: '重新部署',
        confirm: '要將 {branch} 部署到正式環境嗎？',
        stopped: '建置已停止。訪客看到的仍是上一個版本。',
        copied: '已複製網址',
        empty: '還沒有任何部署。',
      },
    },
    {
      id: 'de', name: 'Deutsch', english: 'German', outdated: ['kept', 'canceled'],
      lines: {
        title: 'Deployments',
        kept: 'Vorschauen werden 14 Tage nach dem letzten Deployment gelöscht.',
        today: { one: '{count} Deployment heute', other: '{count} Deployments heute' },
        canceled: 'Abgebrochen von {name}',
        files: '{count} Dateien seit dem {date} geändert',
        redeploy: 'Erneut bereitstellen',
        confirm: '{branch} in Produktion bereitstellen?',
        stopped: 'Der Build wurde abgebrochen. Ihre Besucher sehen weiterhin die letzte Version.',
        copied: 'Adresse kopiert',
        empty: 'Noch nichts bereitgestellt.',
      },
    },
    { id: 'pl', name: 'Polski', english: 'Polish', added: true, outdated: [], lines: {} },
  ],
}
