// Fictional patient home areas with rough map points, used to sort clinics by distance.
export const AREAS = [
  { name: "KwaDabeka", lat: -29.785, lng: 30.9 },
  { name: "Clermont", lat: -29.76, lng: 30.86 },
  { name: "Pinetown", lat: -29.815, lng: 30.86 },
  { name: "Ndwedwe", lat: -29.52, lng: 30.94 },
  { name: "Edendale", lat: -29.648, lng: 30.31 },
  { name: "Pietermaritzburg", lat: -29.6, lng: 30.38 },
  { name: "Ixopo", lat: -30.155, lng: 30.06 },
] as const;

export const FACILITY_KIND_LABEL: Record<string, string> = {
  warehouse: "Provincial warehouse",
  hospital: "Hospital",
  chc: "Community health centre",
  clinic: "Rural clinic",
  mobile_clinic: "Mobile clinic",
};

export const DEMO_STAFF_PASSWORD = "SmartMed2026!";
export const DEMO_STAFF = [
  { facility: "Provincial Warehouse Pietermaritzburg", kind: "warehouse", staffNumber: "PMB-WH-001" },
  { facility: "Edendale Hospital", kind: "hospital", staffNumber: "EDH-001" },
  { facility: "KwaDabeka CHC", kind: "chc", staffNumber: "KDB-001" },
  { facility: "Ndwedwe Rural Clinic", kind: "clinic", staffNumber: "NDW-001" },
  { facility: "Ixopo Rural Clinic", kind: "clinic", staffNumber: "IXO-001" },
  { facility: "Mobile Clinic Unit 1", kind: "mobile_clinic", staffNumber: "MCU-001" },
] as const;

export const DEMO_PATIENT = { cell: "0820000001", pin: "1234" };

export type AccountKind = "patient" | "staff" | "other";

export function accountDestination(kind: AccountKind): "/patient" | "/dashboard" {
  return kind === "patient" ? "/patient" : "/dashboard";
}

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const dLat = r(b.lat - a.lat);
  const dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export const isCell = (s: string) => /^0\d{9}$/.test(s);
export const isPin = (s: string) => /^\d{4}$/.test(s);
