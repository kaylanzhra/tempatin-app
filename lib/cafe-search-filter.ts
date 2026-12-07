import type { CafeFilterOption, CafeListing } from "@/lib/cafe-search-data";

export function filterCafeListings(
  cafes: CafeListing[],
  query: string,
  selectedFacilityKeys: string[],
  filterOptions: CafeFilterOption[],
) {
  const normalizedQuery = query.trim().toLocaleLowerCase("id-ID");
  const optionsByKey = new Map(filterOptions.map((option) => [option.key, option]));
  return cafes.filter((cafe) => {
    const matchesQuery = !normalizedQuery ||
      cafe.name.toLocaleLowerCase("id-ID").includes(normalizedQuery) ||
      cafe.address.toLocaleLowerCase("id-ID").includes(normalizedQuery);
    if (!matchesQuery) return false;
    const facilityIds = new Set(cafe.facilities.map((facility) => facility.id));
    return selectedFacilityKeys.every((key) =>
      optionsByKey.get(key)?.facilityIds.some((id) => facilityIds.has(id)) ?? false,
    );
  });
}
