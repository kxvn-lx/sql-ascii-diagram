import type { Column, Relation, Schema, Table } from './schema-types'

type Constraint = {
  table: string
  kind: 'primary' | 'unique' | 'foreign'
  columns: string[]
  refTable?: string
  refColumns: string[]
}

const IDENT = String.raw`(?:"[^"]*"|\x60[^\x60]*\x60|\[[^\]]*\]|[\w$]+)`
const QUALIFIED = String.raw`${IDENT}(?:\s*\.\s*${IDENT})*`
const IDENT_RE = new RegExp(IDENT, 'g')
const CREATE_RE = new RegExp(
  String.raw`\bCREATE\s+(?:(?:GLOBAL|LOCAL)\s+)?(?:(?:TEMP|TEMPORARY|UNLOGGED)\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(${QUALIFIED})\s*\(`,
  'gi',
)
const ALTER_RE = new RegExp(
  String.raw`\bALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:ONLY\s+)?(${QUALIFIED})\s+ADD\s+([^;]*)`,
  'gi',
)
const CONSTRAINT_RE = new RegExp(
  String.raw`^(?:CONSTRAINT\s+${IDENT}\s+)?(PRIMARY\s+KEY|UNIQUE|FOREIGN\s+KEY)(?:\s+(?:KEY|INDEX))?(?:\s+NULLS\s+(?:NOT\s+)?DISTINCT)?\s*(?:${IDENT}\s*)?\(((?:[^()]|\([^()]*\))*)\)(?:\s*REFERENCES\s+(${QUALIFIED})\s*(?:\(([^)]*)\))?)?`,
  'i',
)
const REFERENCE_RE = new RegExp(String.raw`\bREFERENCES\s+(${QUALIFIED})(?:\s*\(([^)]*)\))?`, 'i')
const TABLE_ENTRY_RE = /^(?:CONSTRAINT|PRIMARY|FOREIGN|UNIQUE|CHECK|KEY|INDEX|EXCLUDE|FULLTEXT|SPATIAL)\b/i
const COLUMN_KEYWORDS = new Set([
  'CONSTRAINT', 'PRIMARY', 'NOT', 'NULL', 'UNIQUE', 'REFERENCES', 'DEFAULT', 'CHECK', 'GENERATED',
  'COLLATE', 'AUTO_INCREMENT', 'AUTOINCREMENT', 'IDENTITY', 'ON', 'COMMENT',
])
const CLOSERS: Record<string, string> = { "'": "'", '"': '"', '`': '`', '[': ']' }
const CONSTRAINT_KINDS: Record<string, Constraint['kind']> = { P: 'primary', U: 'unique', F: 'foreign' }

const stripComments = (sql: string) => {
  let output = ''
  let inString = false
  for (let index = 0; index < sql.length; index++) {
    const char = sql.charAt(index)
    const pair = sql.slice(index, index + 2)
    if (!inString && pair === '--') {
      const end = sql.indexOf('\n', index)
      index = end === -1 ? sql.length : end - 1
    } else if (!inString && pair === '/*') {
      const end = sql.indexOf('*/', index + 2)
      index = end === -1 ? sql.length : end + 1
      output += ' '
    } else {
      if (char === "'") inString = !inString
      output += char
    }
  }
  return output
}

const scanTopLevel = (
  text: string,
  start: number,
  visit: (char: string, index: number, depth: number) => boolean,
) => {
  let closer = ''
  let depth = 0
  for (let index = start; index < text.length; index++) {
    const char = text.charAt(index)
    if (closer) {
      if (char === closer) closer = ''
      continue
    }
    const opened = CLOSERS[char]
    if (opened) {
      closer = opened
      continue
    }
    if (char === '(') depth++
    else if (char === ')') depth--
    if (visit(char, index, depth)) return
  }
}

const readBody = (text: string, start: number) => {
  let end = text.length
  scanTopLevel(text, start, (_, index, depth) => {
    if (depth < 0) end = index
    return depth < 0
  })
  return text.slice(start, end)
}

const splitTopLevel = (text: string, isSeparator: (char: string) => boolean) => {
  const parts: string[] = []
  let last = 0
  scanTopLevel(text, 0, (char, index, depth) => {
    if (depth === 0 && isSeparator(char)) {
      parts.push(text.slice(last, index))
      last = index + 1
    }
    return false
  })
  return [...parts, text.slice(last)].map((part) => part.trim()).filter(Boolean)
}

const unquote = (identifier: string) => (/^["`[]/.test(identifier) ? identifier.slice(1, -1) : identifier)

const segments = (qualified: string) => [...qualified.matchAll(IDENT_RE)].map(([part]) => unquote(part))

const tableKey = (qualified: string) =>
  [...qualified.matchAll(IDENT_RE)].map(([part]) => (part.startsWith('"') ? unquote(part) : unquote(part).toLowerCase())).join('\0')

const lastOf = (key: string) => key.split('\0').at(-1)

const stripGroups = (text: string): string => {
  const stripped = text.replace(/\([^()]*\)/g, '')
  return stripped === text ? text : stripGroups(stripped)
}

const sameSet = (left: Column[], right: Column[]) =>
  left.length === right.length && left.every((column) => right.includes(column))

const parseList = (list: string | undefined) =>
  list
    ? splitTopLevel(list, (char) => char === ',').map((item) => unquote(item.replace(/\s*\(.*$/, '').replace(/\s+(?:ASC|DESC)$/i, '')))
    : []

const tokenize = (entry: string) =>
  splitTopLevel(entry, (char) => /\s/.test(char)).reduce<string[]>(
    (tokens, token) =>
      tokens.length > 0 && /^[([]/.test(token) ? [...tokens.slice(0, -1), `${tokens.at(-1)}${token}`] : [...tokens, token],
    [],
  )

const parseConstraint = (entry: string, table: string): Constraint | undefined => {
  const match = CONSTRAINT_RE.exec(entry.trim())
  if (!match) return undefined
  const [, keyword = '', columns, refTable, refColumns] = match
  return {
    table,
    kind: CONSTRAINT_KINDS[keyword.charAt(0).toUpperCase()] ?? 'foreign',
    columns: parseList(columns),
    refTable: refTable === undefined ? undefined : tableKey(refTable),
    refColumns: parseList(refColumns),
  }
}

const parseColumn = (entry: string, table: string) => {
  const [rawName = '', ...rest] = tokenize(entry)
  const typeEnd = rest.findIndex((token) => COLUMN_KEYWORDS.has((/^\w*/.exec(token)?.[0] ?? '').toUpperCase()))
  const typeTokens = typeEnd === -1 ? rest : rest.slice(0, typeEnd)
  const flags = rest.slice(typeTokens.length).join(' ').replace(/'(?:[^']|'')*'/g, "''")
  const bareFlags = stripGroups(flags)
  const name = unquote(rawName)
  const isPrimary = /\bPRIMARY\s+KEY\b/i.test(bareFlags)
  const reference = REFERENCE_RE.exec(flags)
  const column: Column = {
    name,
    type: typeTokens.join(' ').replace(/\s+/g, ' ').toLowerCase(),
    isPrimary,
    isForeign: false,
    isNotNull: isPrimary || /\bNOT\s+NULL\b/i.test(bareFlags),
    isUnique: /\bUNIQUE\b/i.test(bareFlags),
  }
  const constraint: Constraint | undefined = reference
    ? { table, kind: 'foreign', columns: [name], refTable: tableKey(reference[1] ?? ''), refColumns: parseList(reference[2]) }
    : undefined
  return { column, constraint }
}

const findColumn = (table: Table, name: string) =>
  table.columns.find((column) => column.name.toLowerCase() === name.toLowerCase())

export const parseSql = (sql: string): Schema => {
  const text = stripComments(sql)
  const definitions = new Map<string, { table: Table; qualified: string; constraints: Constraint[] }>()

  for (const match of text.matchAll(CREATE_RE)) {
    const qualified = match[1] ?? ''
    const key = tableKey(qualified)
    const columns: Column[] = []
    const constraints: Constraint[] = []
    for (const entry of splitTopLevel(readBody(text, match.index + match[0].length), (char) => char === ',')) {
      const parsed = TABLE_ENTRY_RE.test(entry) ? { constraint: parseConstraint(entry, key) } : parseColumn(entry, key)
      if ('column' in parsed) columns.push(parsed.column)
      if (parsed.constraint) constraints.push(parsed.constraint)
    }
    const parts = segments(qualified)
    definitions.set(key, { table: { name: parts.at(-1) ?? qualified, columns }, qualified: parts.join('.'), constraints })
  }

  const keys = [...definitions.keys()]
  for (const [key, { table, qualified }] of definitions)
    if (keys.filter((other) => lastOf(other) === lastOf(key)).length > 1) table.name = qualified

  const tables = new Map([...definitions].map(([key, { table }]) => [key, table]))
  const resolve = (key = '') => {
    const matches = keys.filter((other) => lastOf(other) === lastOf(key))
    return tables.get(key) ?? (matches.length === 1 ? tables.get(matches[0] ?? '') : undefined)
  }
  const constraints = [
    ...[...definitions.values()].flatMap((definition) => definition.constraints),
    ...[...text.matchAll(ALTER_RE)].flatMap(([, qualified = '', actions = '']) => {
      const key = tableKey(qualified)
      return splitTopLevel(actions, (char) => char === ',')
        .filter((action, index) => index === 0 || /^ADD\s/i.test(action))
        .flatMap((action) => {
          const entry = action.replace(/^ADD\s+/i, '').replace(/^COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?/i, '')
          if (TABLE_ENTRY_RE.test(entry)) return parseConstraint(entry, key) ?? []
          const { column, constraint } = parseColumn(entry, key)
          resolve(key)?.columns.push(column)
          return constraint ?? []
        })
    }),
  ]

  const compositeUniques = new Map<Table, Column[][]>()
  for (const { table, kind, columns } of constraints) {
    const owner = resolve(table)
    if (!owner || kind === 'foreign') continue
    const members = columns.flatMap((name) => findColumn(owner, name) ?? [])
    if (kind === 'primary') members.forEach((column) => (column.isPrimary = column.isNotNull = true))
    else if (members.length > 1) compositeUniques.set(owner, [...(compositeUniques.get(owner) ?? []), members])
    else members.forEach((column) => (column.isUnique = true))
  }
  const keySets = ({ columns }: Table) => [
    columns.filter((column) => column.isPrimary),
    ...columns.filter((column) => column.isUnique).map((column) => [column]),
  ]

  const relations = new Map<string, Relation>()
  for (const { table, kind, columns: names, refTable, refColumns } of constraints) {
    const from = resolve(table)
    if (kind !== 'foreign' || !from) continue
    const columns = names.flatMap((name) => findColumn(from, name) ?? [])
    const [first] = columns
    if (!first || columns.length !== names.length) continue
    columns.forEach((column) => (column.isForeign = true))
    const to = resolve(refTable)
    if (!to) continue
    const target = refColumns[0] ?? to.columns.find((column) => column.isPrimary)?.name ?? ''
    const relation = {
      fromTable: from.name,
      fromColumns: columns.map((column) => column.name),
      toTable: to.name,
      toColumn: findColumn(to, target)?.name ?? target,
      isOneToOne: [...keySets(from), ...(compositeUniques.get(from) ?? [])].some((set) => sameSet(set, columns)),
      isMandatory: columns.every((column) => column.isNotNull),
      isIdentifying: columns.every((column) => column.isPrimary),
    }
    relations.set([from.name, ...columns.map((column) => column.name), to.name].join('\0'), relation)
  }

  return { tables: [...tables.values()], relations: [...relations.values()] }
}
