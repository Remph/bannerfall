/** The villages by name, equal names by their place in the list; umlauts sort with their letter. */
export function byName<V extends { name: string }>(villages: readonly V[]): V[] {
  return [...villages].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}
