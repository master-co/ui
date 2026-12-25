/**
 * The prompts of the library. A blank is a word in square brackets in the text, and `blanks` says how it is asked
 * for, in the order of the form: a line, several lines, or one of a few options.
 */
export const prompts = [
  {
    id: 'release-notes',
    title: 'Release notes',
    about: 'From a list of changes to what a reader gains',
    kind: 'writing',
    by: ['Misaki Sato', 'misaki-sato'],
    used: 34,
    text: 'Write release notes for [product], version [version].\n\nThese are the changes:\n[changes]\n\nStart with what readers can do now that they could not do before. Then name what was fixed, in one line each. Keep it under [size], and leave out anything only we would notice.',
    blanks: [
      { name: 'product', label: 'Product', hint: 'Atlas Docs' },
      { name: 'version', label: 'Version', hint: '3.2' },
      { name: 'size', label: 'Length', options: ['100 words', '200 words', '400 words'] },
      { name: 'changes', label: 'Changes', hint: 'Paste the merged titles, one on a line', long: true }
    ]
  },
  {
    id: 'refund-reply',
    title: 'Answer a refund request',
    about: 'Kind and clear, with the amount and the day',
    kind: 'support',
    by: ['Po-han Chen', 'pohan-chen'],
    used: 58,
    text: 'Write a reply to [customer], who asks for a refund because [reason].\n\nWe [decision]. Say so in the first sentence. If money goes back, say how much and that it takes up to 5 working days. No more than 80 words, and no “unfortunately”.',
    blanks: [
      { name: 'customer', label: 'Customer', hint: 'Rosa Lindqvist' },
      { name: 'decision', label: 'Decision', options: ['refund it in full', 'refund the days that are left', 'do not refund it'] },
      { name: 'reason', label: 'Reason they gave', hint: 'they paid twice', long: true }
    ]
  },
  {
    id: 'incident-note',
    title: 'Explain an outage to customers',
    about: 'What happened, and what it changes',
    kind: 'support',
    by: ['Kenta Nakamura', 'kenta-nakamura'],
    used: 12,
    text: 'Explain an outage to customers who are not engineers.\n\nWhat happened: [cause]\nWhat they noticed: [effect]\nIt lasted [duration].\n\nSay sorry once. End with the one thing we change so that it does not happen again. Do not blame a supplier.',
    blanks: [
      { name: 'duration', label: 'How long', hint: '42 minutes' },
      { name: 'effect', label: 'What they noticed', hint: 'pages did not load in Europe' },
      { name: 'cause', label: 'What happened', hint: 'A certificate was not renewed', long: true }
    ]
  },
  {
    id: 'notes-to-tasks',
    title: 'Turn notes into tasks',
    about: 'A line each, with a person and a day',
    kind: 'team',
    by: ['Yi-ching Lin', 'yiching-lin'],
    used: 91,
    text: 'Turn these notes into tasks:\n[notes]\n\nOne task on a line, starting with a verb. Add the person and the day in brackets. The latest possible day is [day]. When a task has no person, write “nobody yet” instead of guessing.',
    blanks: [
      { name: 'day', label: 'Latest day', hint: 'Thursday 31 December' },
      { name: 'notes', label: 'Notes', hint: 'Paste them as they are', long: true }
    ]
  },
  {
    id: 'interview',
    title: 'Questions for an interview',
    about: 'Five, about work the person has done',
    kind: 'team',
    by: ['Mei-ling Wang', 'meiling-wang'],
    used: 17,
    text: 'Write five questions for an interview with a [role]. The interview takes [time].\n\nAsk about work the person has done, not about what they would do. After each question, say in one line what a good answer shows.',
    blanks: [
      { name: 'role', label: 'Role', hint: 'product designer' },
      { name: 'time', label: 'Time', options: ['30 minutes', '45 minutes', '60 minutes'] }
    ]
  },
  {
    id: 'name-feature',
    title: 'Name a feature',
    about: 'Ten names, none of them clever',
    kind: 'writing',
    by: ['Seo-yeon Kim', 'seoyeon-kim'],
    used: 23,
    text: 'Suggest ten names for a feature that lets people [does].\n\nUse words that [readers] already use for it. Two words at most. No invented words, and nothing that needs an explanation. Put your three best first.',
    blanks: [
      { name: 'readers', label: 'Readers', hint: 'people who run a shop' },
      { name: 'does', label: 'What it lets people do', hint: 'see a page before it is live', long: true }
    ]
  }
]
