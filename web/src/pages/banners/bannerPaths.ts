/** `/v/1/banners`: the Banner Hall page, reached from the village overview only. */
export function bannersPath(villageId: number): string {
  return `/v/${villageId}/banners`;
}
