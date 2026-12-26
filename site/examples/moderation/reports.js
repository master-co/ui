/**
 * What people have reported, the oldest first, and the rules of the place.
 *
 * A report has the `thing` itself, what stands `before` and `after` it, and why it was reported: `reasons` by rule,
 * with how many people gave it, and what some of them wrote. `cover` says what is covered until somebody asks to see
 * it: the `picture`, the `words`, or a `part` of the words, which stands in them as `{part}`. Each choice has the
 * words for the author and for the people who reported; without words the author is not told. A choice with `second`
 * waits for that person to agree.
 */
export const rules = {
  kind: { name: 'Rule 1: Kind to the person', says: 'Say what is wrong with the idea, not with whoever had it.' },
  subject: { name: 'Rule 2: On the subject', says: 'An answer helps with the question above it.' },
  private: { name: 'Rule 3: No private details', says: 'Other people’s numbers and addresses stay out, also when it is kindly meant.' },
  own: { name: 'Rule 4: Your own words and pictures', says: 'Show what you made yourself, or say whose it is.' },
  selling: { name: 'Rule 5: No selling', says: 'Show what you have built. Leave out offers, prices and codes.' },
}

const thanks = 'Thank you for telling us.'
const again = 'If you see it differently, answer this message, and somebody who has not decided about it will look again.'

export const queue = {
  oldest: 'yesterday at 18:40',
  /** How many covered things the reader has looked at in the last hour, and from how many on a break is offered. */
  seen: 5,
  enough: 6,
  reports: [
    {
      id: 'desk',
      thread: 'Where do you deploy from? Show us your desk.',
      before: { by: 'Amara Osei', on: '23 December', words: 'A kitchen table in Accra, and a cat that sleeps on the laptop.' },
      thing: { by: 'Bence Varga', on: '24 December', words: 'My corner by the window. The light is best before nine.', picture: { src: '/demo/scenes/interior-desk-window-16x9.webp', alt: 'A wooden desk by a window, with a pleated lamp, a screen and a keyboard on it' } },
      after: { by: 'Tomás Ferreira', on: '24 December', words: 'Where is that lamp from?' },
      about: 'Here since June 2025, 31 posts, none removed',
      cover: { kind: 'picture', name: 'the picture' },
      reasons: [{ rule: 'own', people: 2, quotes: [{ by: 'Ines Duarte', words: 'That is my photo. It has been on my own page since spring.' }] }],
      choices: [
        { id: 'leave', name: 'Leave it up', does: 'It keeps to the rules.', button: 'Leave it up and tell them', done: 'The post stays up.', reporters: `${thanks} We have looked at the picture and left it up: we found nothing that shows it is somebody else’s.` },
        { id: 'hide', name: 'Hide the picture', does: 'The words of the post stay.', button: 'Hide the picture and tell them', done: 'The picture is hidden.', author: `Hello Bence, the picture in your post is hidden now. We were told that somebody else took it, and rule 4 asks for your own pictures, or for the name of whoever made them. Your words are still up. ${again}`, reporters: `${thanks} The picture is hidden. The words of the post stay, since they keep to the rules.` },
        { id: 'remove', name: 'Remove the post', does: 'The picture and the words go.', button: 'Remove the post and tell them', done: 'The post is removed.', author: `Hello Bence, your post “My corner by the window” is removed. We were told that somebody else took the picture, and rule 4 asks for your own pictures, or for the name of whoever made them. ${again}`, reporters: `${thanks} The post is removed, with its picture.` },
      ],
    },
    {
      id: 'number',
      thread: 'My deployment hangs at “Uploading”. Who can look at it?',
      before: { by: 'Noor Haddad', on: '24 December', words: 'It has stood there for an hour, and the log says nothing.' },
      thing: { by: 'Owen Clarke', on: '24 December', words: 'Daniel from support found mine in ten minutes. He picks up his own phone in the evening too: {part}.' },
      after: { by: 'Noor Haddad', on: '24 December', words: 'Thank you, I will try that.' },
      about: 'Here since March 2025, 112 posts, none removed',
      cover: { kind: 'part', name: 'the number', instead: 'phone number', words: '+44 20 7946 0142' },
      reasons: [{ rule: 'private', people: 4, quotes: [{ by: 'Rosa Lindqvist', words: 'He may not know that his number stands here.' }] }],
      choices: [
        { id: 'leave', name: 'Leave it up', does: 'It keeps to the rules.', button: 'Leave it up and tell them', done: 'The answer stays up.', reporters: `${thanks} We have looked at the answer and left it up: the number is one that support gives out itself.` },
        { id: 'hide', name: 'Hide the number', does: 'The rest of the answer stays.', button: 'Hide the number and tell them', done: 'The number is hidden.', author: `Hello Owen, thank you for helping Noor. We have hidden the phone number in your answer, because it belongs to somebody who did not put it here. The rest of your answer is still up. ${again}`, reporters: `${thanks} The number is hidden, and the rest of the answer stays.` },
        { id: 'remove', name: 'Remove the answer', does: 'Nothing of it stays.', button: 'Remove the answer and tell them', done: 'The answer is removed.', author: `Hello Owen, your answer about a deployment that hangs is removed, because it gives the phone number of somebody who did not put it here. You can write it again without the number. ${again}`, reporters: `${thanks} The answer is removed, and the number with it.` },
      ],
    },
    {
      id: 'quarrel',
      thread: 'Can I serve my docs from /docs on the main domain?',
      before: { by: 'Amara Osei', on: '23 December', words: 'Ask whether you need it. A redirect from /docs to the other address is one line.' },
      thing: { by: 'Jonas Reiter', on: '24 December', words: 'Typical. Somebody who has never run a server explains servers to the rest of us. Go back to your cat.' },
      after: { by: 'Amara Osei', on: '24 December', words: 'I run three servers. The cat runs me.' },
      about: 'Here since May 2024, 86 posts, 1 removed',
      cover: { kind: 'words', name: 'the comment', says: 'Three people call it an insult.' },
      reasons: [
        { rule: 'kind', people: 3, quotes: [{ by: 'Rosa Lindqvist', words: 'This is about a person, not about the question.' }] },
        { rule: 'subject', people: 2, quotes: [{ by: 'Tomás Ferreira', words: 'They tease each other everywhere. It only does not belong here.' }] },
      ],
      choices: [
        { id: 'leave', name: 'Leave it up', does: 'It keeps to the rules.', button: 'Leave it up and tell them', done: 'The comment stays up.', reporters: `${thanks} We have read the comment and what stands around it, and left it up: the two know each other, and nobody else is meant.` },
        { id: 'hide', name: 'Hide it for now', does: 'Until Jonas has rewritten it.', button: 'Hide it for now and tell them', done: 'The comment is hidden until it is rewritten.', author: `Hello Jonas, your comment is hidden until you have rewritten it. It is about Amara and not about the redirect, and rule 1 asks for the other way round. What you know about servers is welcome under the question. ${again}`, reporters: `${thanks} The comment is hidden, and Jonas has been asked to rewrite it.` },
        { id: 'remove', name: 'Remove the comment', does: 'Nothing of it stays.', button: 'Remove the comment and tell them', done: 'The comment is removed.', author: `Hello Jonas, your comment is removed. It is about Amara and not about the redirect, and rule 1 asks for the other way round. ${again}`, reporters: `${thanks} The comment is removed.` },
      ],
    },
    {
      id: 'offer',
      thread: 'Which plan do I need for two people?',
      before: { by: 'Mira Novak', on: '25 December', words: 'We are two, and we have three small sites.' },
      thing: { by: 'quickship-42', on: '25 December', words: 'Do not pay for this. The same for life, $9, only today: quickship.example' },
      about: 'Here since today, 7 posts, none removed',
      reasons: [{ rule: 'selling', people: 7, quotes: [{ by: 'Amara Osei', words: 'The same words stand under six other questions.' }] }],
      choices: [
        { id: 'leave', name: 'Leave it up', does: 'It keeps to the rules.', button: 'Leave it up and tell them', done: 'The answer stays up.', reporters: `${thanks} We have looked at the answer and left it up.` },
        { id: 'remove', name: 'Remove the answer', does: 'The account can go on writing.', button: 'Remove the answer and tell them', done: 'The answer is removed.', author: `Hello, your answer is removed, because it is an offer, and rule 5 asks to leave offers out. What you have built yourself is welcome in “What did you ship this year?”. ${again}`, reporters: `${thanks} The answer is removed.` },
        { id: 'block', name: 'Block the account', does: 'Its 7 posts go. Kenta has to agree.', second: 'Kenta', button: 'Ask Kenta to agree', done: 'The posts are hidden, and Kenta is asked.', author: `Hello, this account is blocked, and its posts are removed. They were offers, the same under seven questions, and rule 5 asks to leave offers out. ${again}`, reporters: `${thanks} The answer is removed, and the account can no longer write here.` },
      ],
    },
    {
      id: 'appeal',
      thread: 'What did you ship this year?',
      before: { by: 'Rosa Lindqvist', on: '19 December', words: 'The docs of a small library, on the main domain at last.' },
      thing: { by: 'Mateus Rocha', on: '20 December', words: 'A calendar for small choirs. It prints, and that was the hard part. I wrote down how we did it: choir-calendar.example/notes' },
      about: 'Here since October 2026, 4 posts, 1 removed',
      appeal: { by: 'Kenta', on: 'Tuesday 22 December', words: 'I did not want to sell anything. The page is our notes on printing, and there is nothing to buy on it.' },
      reasons: [{ rule: 'selling', people: 1, quotes: [{ by: 'Jonas Reiter', words: 'Another one who came to advertise.' }] }],
      choices: [
        { id: 'back', name: 'Put it back', does: 'In its place, with its date.', button: 'Put it back and tell them', done: 'The post is back.', author: 'Hello Mateus, your post is back in its place. We looked at the page again: it is notes and not an offer, and it should not have been removed. We are sorry for the three days it was gone.', reporters: 'You reported this post, and it was removed. After a second look it is back: the page it leads to sells nothing.' },
        { id: 'keep', name: 'Keep it removed', does: 'The first decision stands.', button: 'Keep it removed and tell Mateus', done: 'The post stays removed.', author: 'Hello Mateus, somebody else has looked at your post now, and it stays removed. The page it leads to has an offer on it, and rule 5 asks to leave offers out. You can post your notes here as text. This was the second look, and there is no third.', reporters: '' },
      ],
    },
  ],
}
