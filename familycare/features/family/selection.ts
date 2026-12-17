import type { MyFamily } from "./api";

export function resolveActiveFamily(
  families: MyFamily[],
  activeFamilyId: string | null,
): MyFamily | null {
  if (families.length === 0) return null;
  return (
    families.find((item) => item.family.id === activeFamilyId) ??
    families[0] ??
    null
  );
}
