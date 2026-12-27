/** The list with the item at `from` moved to `to`; out-of-range moves leave it as it is. */
export const moveItem = <T>(list: T[], from: number, to: number): T[] => {
  if (from < 0 || from >= list.length || to < 0 || to >= list.length || from === to) return list
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/** `list` with the items named in `ids` in that order; they share their places, others keep theirs. */
export const reorderWithin = <T extends { id: string }>(list: T[], ids: string[]): T[] => {
  const byId = new Map(list.map((item) => [item.id, item]))
  const moved = ids.flatMap((id) => byId.get(id) ?? [])
  const places = new Set(moved.map((item) => item.id))
  let next = 0
  return list.map((item) => (places.has(item.id) ? moved[next++] : item))
}
