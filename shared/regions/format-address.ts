import { resolveRegion, type RegionSelection } from "./index";

// Some municipalities and directly administered counties have the same
// displayed name at adjacent levels. Keep each name once, in order.
export function formatRegionNames(names: (string | undefined)[]): string {
  return names.filter((name, index) => !!name && name !== names[index - 1]).join(" ");
}

export function formatRegionCodes(region: Partial<RegionSelection> | undefined): string {
  if (!region?.provinceCode || !region.cityCode || !region.districtCode) return "";
  const resolved = resolveRegion({ provinceCode: region.provinceCode, cityCode: region.cityCode, districtCode: region.districtCode });
  return resolved ? formatRegionNames([resolved.province, resolved.city, resolved.district]) : "";
}
