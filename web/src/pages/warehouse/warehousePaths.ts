/** `/v/1/warehouse`: the warehouse page, reached from the village overview and the resource bar. */
export function warehousePath(villageId: number): string {
  return `/v/${villageId}/warehouse`;
}
