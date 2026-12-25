/** The run this example shows. An application asks its pipeline for the same facts: `took` and `steps` are seconds. */
export const jobs = [
  { id: 'lint', name: 'Lint', after: [], status: 'passed', took: 9, steps: [['Check out 9c3e5a2', 1], ['Install 412 packages', 3], ['Read 184 files', 5]] },
  { id: 'types', name: 'Types', after: [], status: 'passed', took: 7, steps: [['Check out 9c3e5a2', 1], ['Install 412 packages', 3], ['Check the types', 3]] },
  { id: 'unit', name: 'Unit tests', after: [], status: 'passed', took: 18, steps: [['Check out 9c3e5a2', 1], ['Install 412 packages', 3], ['Run 214 tests', 14]] },
  { id: 'build', name: 'Build', after: ['lint', 'types', 'unit'], status: 'passed', took: 48, steps: [['Install 412 packages', 4], ['Read the prices from api.atlas.dev', 2], ['Prerender 38 pages', 36], ['Keep the build, 4.2 MB', 6]] },
  { id: 'browser', name: 'Browser tests', after: ['build'], status: 'failed', took: 64, steps: [['Fetch the build', 3], ['Start Chromium', 9], ['Run 46 tests', 51], ['Keep a screenshot', 1]] },
  { id: 'access', name: 'Accessibility', after: ['build'], status: 'passed', took: 31, steps: [['Fetch the build', 3], ['Start Chromium', 9], ['Check 38 pages', 19]] },
  { id: 'send', name: 'Send to regions', after: ['browser', 'access'], status: 'waiting', took: 14, steps: [['Send 4.2 MB to 14 regions', 6], ['Check that each one answers', 8]] },
  { id: 'switch', name: 'Switch atlas.dev', after: ['send'], status: 'waiting', took: 3, steps: [['Point atlas.dev at 9c3e5a2', 1], ['Clear the old pages', 2]] },
]

export const time = (seconds) => seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min${seconds % 60 ? ` ${seconds % 60} s` : ''}`
