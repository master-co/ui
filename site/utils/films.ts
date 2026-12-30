/**
 * The films an article can show, each a 4:5 file in `public/film` with a poster of the same name. A film whose words
 * were set in another language has a file of its own, `<name>.<locale>.mp4`; the rest of the languages see English.
 * A new cut takes a new name: the site lets a browser keep these for a month (`public/_headers`).
 */
export const filmSize = { width: 864, height: 1080 }

const films: Record<string, { seconds: number, uploaded: string, locales?: string[] }> = {
  'eight-details': { seconds: 36, uploaded: '2026-12-31' },
  'fourteen-details': { seconds: 72, uploaded: '2026-12-31', locales: ['tw'] }
}

export function filmOf(name: string, locale: string) {
  const film = films[name]
  if (!film) throw new Error(`Name the film "${name}" in site/utils/films.ts`)
  const file = film.locales?.includes(locale) ? `${name}.${locale}` : name
  return { src: `/film/${file}.mp4`, poster: `/film/${file}.webp`, duration: `PT${film.seconds}S`, uploaded: film.uploaded }
}

/**
 * A film in the Markdown edition of an article: its title as a link to the file, the line under it, then the list
 * the article gives beside it.
 */
export function filmMarkdown(source: string, origin: string, locale: string): string {
  const markdown = source
    .replace(/^<Film name="([\w-]+)" title="([^"\n]+)" description="([^"\n]+)">[ \t]*$/gm, (_, name: string, title: string, description: string) =>
      `**[${title}](${origin}${filmOf(name, locale).src})**\n\n${description}`)
    .replace(/^<\/Film>[ \t]*$/gm, '')
  if (/^<\/?Film\b/m.test(markdown)) throw new Error('Film needs standalone tags with a name, a title and a description, in that order.')
  return markdown
}
