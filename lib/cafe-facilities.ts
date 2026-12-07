import type { CafeFacility, CafeFilterOption } from "@/lib/cafe-search-data";

const facilityGroups = [
  { key: "wifi", label: "Wi-Fi", names: ["wi-fi", "wifi", "wi fi"] },
  { key: "colokan", label: "Colokan", names: ["colokan", "stop kontak"] },
  { key: "musala", label: "Musala", names: ["musala", "musholla", "mushola"] },
  { key: "indoor", label: "Indoor", names: ["indoor", "tempat duduk indoor"] },
  { key: "outdoor", label: "Outdoor", names: ["outdoor", "tempat duduk outdoor"] },
  { key: "smoking-area", label: "Smoking area", names: ["smoking area", "area merokok"] },
];

function normalize(name: string) {
  return name.trim().toLocaleLowerCase("id-ID").replace(/\s+/g, " ");
}

function findGroup(name: string) {
  return facilityGroups.find((group) => group.names.includes(normalize(name)));
}

export function displayFacilityName(name: string) {
  return findGroup(name)?.label ?? name.trim();
}

/** Only named aliases share a group; unknown facilities keep their database identity. */
export function makeFilterOptions(facilities: Pick<CafeFacility, "id" | "name">[]): CafeFilterOption[] {
  const options = new Map<string, CafeFilterOption>();
  for (const facility of facilities) {
    const group = findGroup(facility.name);
    const key = group?.key ?? `facility:${facility.id}`;
    const option = options.get(key);
    if (option) {
      if (!option.facilityIds.includes(facility.id)) option.facilityIds.push(facility.id);
    } else {
      options.set(key, { id: facility.id, key, label: displayFacilityName(facility.name), facilityIds: [facility.id] });
    }
  }
  return [...options.values()];
}

/** Presentation only: keep the complete cafe.facilities array for ID matching. */
export function uniqueDisplayFacilities(facilities: CafeFacility[]): CafeFacility[] {
  const seen = new Set<string>();
  return facilities.filter((facility) => {
    const label = displayFacilityName(facility.name);
    if (seen.has(label)) return false;
    seen.add(label);
    return true;
  });
}
