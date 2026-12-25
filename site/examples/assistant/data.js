/**
 * What the assistant answers here. `doing` is said while the work runs and `done` when it is over; `made` is the
 * document the answer wrote or changed, with its version and the section to show.
 */
export const answers = {
  back: {
    prompt: 'What do we do if something goes wrong on Monday?',
    doing: 'Reading the cutover plan',
    done: 'Changed the cutover plan',
    seconds: 6,
    paragraphs: ['The old site is still there, so going back is quick: two DNS records, and at most five minutes. I added a section that says how, and who decides after half past ten.'],
    made: { key: 'plan', version: 3, part: 'assistant-plan-back' },
  },
  email: {
    prompt: 'Write to Haruto about what he has to do.',
    doing: 'Writing the email',
    done: 'Wrote the email from the plan',
    seconds: 8,
    paragraphs: ['Here it is. It asks for two things, one on Sunday and one on Monday, and says that mail does not change. I have not sent it.'],
    made: { key: 'email', name: 'Email to Haruto', meta: 'Not sent' },
  },
  week: {
    prompt: 'What did we deploy this week?',
    doing: 'Reading the deployments since Monday',
    done: 'Read 14 deployments of 5 projects',
    seconds: 4,
    paragraphs: [
      'Fourteen deployments, and thirteen are fine. Atlas had five, Borealis four, Cinder and Ember two each, and Drift one.',
      'The one that failed is Ember’s from this morning. The one before it, from Wednesday, is still what your customers see.',
    ],
  },
  quiet: {
    prompt: 'Which previews can we delete?',
    doing: 'Reading the previews of 12 projects',
    done: 'Read 58 previews of 12 projects',
    seconds: 5,
    paragraphs: ['Twenty-two of the 58 belong to branches that were merged or deleted, and nobody opened them in December. The oldest is from 3 September. I have not deleted anything: say the word and I will list them first.'],
  },
}

/** What is said when nothing prepared fits: it asks, and does not guess. */
export const unsure = {
  doing: 'Looking for what you mean',
  done: 'Changed nothing',
  seconds: 2,
  paragraphs: ['I am not sure what this is about, so I changed nothing. Name the project, the step or the document, and I will look again.'],
}
