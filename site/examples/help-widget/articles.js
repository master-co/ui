/** The articles the panel can open. `on` says for which screen it is offered before anything is searched. */
export const articles = [
  {
    id: 'domain-connect', on: 'domains', title: 'Connect a domain you own',
    text: 'You need the sign-in of the company you bought the domain from. It takes about five minutes, and then up to an hour before visitors see your project.',
    steps: ['In Domains, press Add a domain and type its name.', 'Copy the record that Atlas shows you.', 'Paste it into the DNS settings at your provider.', 'Come back to Domains. It says Live once the record has been found.']
  },
  {
    id: 'domain-pending', on: 'domains', title: 'Why a domain stays pending',
    text: 'Pending means that Atlas has not found the record yet. It keeps looking by itself. When an hour has passed, check these in order.',
    steps: ['The record is on the domain itself, not on another one in the same account.', 'Its value is copied whole, without a space at the end.', 'No older record has the same name. Remove it if there is one.']
  },
  {
    id: 'domain-move', on: 'domains', title: 'Move a domain to another project',
    text: 'The domain keeps its record, so nothing changes at your provider and visitors see no gap.',
    steps: ['In Domains, open the domain.', 'Choose the other project under Project.', 'Press Move. The new project answers within a minute.']
  },
  {
    id: 'member-invite', title: 'Invite someone to your team',
    text: 'The invitation is an email with a link that works for seven days. On Pro, the person takes a seat once they accept.',
    steps: ['In Members, press Invite.', 'Type one email address or several.', 'Choose a role and send.']
  },
  {
    id: 'build-failed', title: 'Find out why a build failed',
    text: 'The version that was live stays live, so a failed build never takes a project down.',
    steps: ['Open the deployment that failed.', 'Its log opens at the first error.', 'Fix it and push again, or press Build again if nothing in your code was wrong.']
  },
  {
    id: 'roll-back', title: 'Go back to an earlier deployment',
    text: 'Every deployment is kept as it was built, so going back needs no new build and takes a few seconds.',
    steps: ['In Deployments, open the last one that worked.', 'Press Make live.']
  },
  {
    id: 'plan-change', title: 'Change or cancel your plan',
    text: 'A larger plan starts at once, and you pay for the rest of the month. A smaller one starts with your next invoice.',
    steps: ['In Settings, open Plan.', 'Choose a plan and read what changes.', 'Confirm.']
  },
  {
    id: 'invoice-find', title: 'Find an invoice',
    text: 'Invoices are written on the first of each month and sent to the billing address of the workspace.',
    steps: ['In Settings, open Billing.', 'Download the invoice you need as a PDF.']
  }
]
