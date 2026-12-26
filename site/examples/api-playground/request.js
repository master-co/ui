/**
 * The request as code. A language is a function from the values of the form to lines, and a line is
 * `[field, ...pieces]`: the name of the field it belongs to, or null, then its text. A piece in an array came from the
 * field, and the page draws it in full ink. So what stands in the form and what stands in the code have one source.
 *
 * Values are escaped for the language they stand in, since the code is there to be copied: an apostrophe in a note
 * would otherwise end the string in a shell.
 */
const address = 'https://api.atlas.dev/v1/projects/'

/** What goes into the body, in the order it is documented. A field that was left alone is not sent. */
export function bodyOf({ branch, target, note, clear_cache }) {
  return Object.entries({ branch, target, note, clear_cache }).filter(([, value]) => value !== '' && value !== false)
}

const json = (value) => JSON.stringify(value)
const inShell = (value) => json(value).replaceAll('\'', '\'\\\'\'')
const inScript = (value) => typeof value === 'string' ? `'${json(value).slice(1, -1).replaceAll('\\"', '"').replaceAll('\'', '\\\'')}'` : String(value)
const inPython = (value) => value === true ? 'True' : json(value)

export const languages = {
  curl(values) {
    const body = bodyOf(values)
    return [
      ['project', `curl ${address}`, [encodeURIComponent(values.project)], '/deployments \\'],
      ['key', '  -H "Authorization: Bearer ', [values.live ? '$ATLAS_TOKEN' : values.key.replace(/["$`\\]/g, '\\$&')], '" \\'],
      [null, '  -H "Idempotency-Key: $(uuidgen)" \\'],
      [null, '  --json \'{'],
      ...body.map(([name, value], i) => [name, `    "${name}": `, [inShell(value)], i < body.length - 1 ? ',' : '']),
      [null, '  }\'']
    ]
  },

  javascript(values) {
    return [
      ['project', `const answer = await fetch('${address}`, [encodeURIComponent(values.project)], '/deployments\', {'],
      [null, '  method: \'POST\','],
      [null, '  headers: {'],
      values.live
        ? ['key', '    Authorization: `Bearer ${', ['process.env.ATLAS_TOKEN'], '}`,']
        : ['key', '    Authorization: \'Bearer ', [inScript(values.key).slice(1, -1)], '\','],
      [null, '    \'Content-Type\': \'application/json\','],
      [null, '    \'Idempotency-Key\': crypto.randomUUID(),'],
      [null, '  },'],
      [null, '  body: JSON.stringify({'],
      ...bodyOf(values).map(([name, value]) => [name, `    ${name}: `, [inScript(value)], ',']),
      [null, '  }),'],
      [null, '})'],
      [null, 'console.log(await answer.json())']
    ]
  },

  python(values) {
    return [
      ...values.live ? [['key', 'import os']] : [],
      [null, 'import uuid'],
      [null, 'import requests'],
      [null, ''],
      [null, 'answer = requests.post('],
      ['project', `    "${address}`, [encodeURIComponent(values.project)], '/deployments",'],
      [null, '    headers={'],
      values.live
        ? ['key', '        "Authorization": f"Bearer {', ['os.environ[\'ATLAS_TOKEN\']'], '}",']
        : ['key', '        "Authorization": "Bearer ', [inPython(values.key).slice(1, -1)], '",'],
      [null, '        "Idempotency-Key": str(uuid.uuid4()),'],
      [null, '    },'],
      [null, '    json={'],
      ...bodyOf(values).map(([name, value]) => [name, `        "${name}": `, [inPython(value)], ',']),
      [null, '    },'],
      [null, ')'],
      [null, 'print(answer.json())']
    ]
  }
}
