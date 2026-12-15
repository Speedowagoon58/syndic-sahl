
export type PracticeTerm = 6 | 12 | "lifetime";
export type PracticeProperty = { id: string; name: string; city: string; endsAt: string; lifetime?: true };
export type PracticeProfile = {
  id: string;
  name: string;
  email: string;
  phone: string;
  access: boolean;
  properties: PracticeProperty[];
};

export function addPracticeMonths(iso: string, months: number): string {
  const date = new Date(iso);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0));
  date.setUTCDate(Math.min(day, last.getUTCDate()));
  return date.toISOString();
}

export function createPracticeProfiles(now = new Date()): PracticeProfile[] {
  const date = now.toISOString();
  return [
    { id: "demo-mina", name: "Mina Demo", email: "mina@syndic.example", phone: "", access: true,
      properties: [{ id: "demo-jasmine", name: "Jasmin", city: "Kénitra", endsAt: addPracticeMonths(date, -2) }] },
    { id: "demo-yassine", name: "Yassine Demo", email: "yassine@syndic.example", phone: "", access: true,
      properties: [{ id: "demo-atlas", name: "Atlas", city: "Rabat", endsAt: addPracticeMonths(date, 8) }] },
    { id: "demo-sara", name: "Sara Demo", email: "sara@syndic.example", phone: "", access: false,
      properties: [] },
  ];
}

function normalize(input: string) {
  return input.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();
}
export function findPracticeProfiles(profiles: readonly PracticeProfile[], query: string) {
  return profiles.filter((profile) => normalize([
    profile.name, profile.email, ...profile.properties.flatMap(({ name, city }) => [name, city]),
  ].join(" ")).includes(normalize(query)));
}

export function applyPracticePlan(
  profiles: PracticeProfile[], accountId: string, propertyId: string, term: PracticeTerm, now = new Date(),
): PracticeProfile[] {
  return profiles.map((profile) => profile.id !== accountId ? profile : {
    ...profile,
    properties: profile.properties.map((building) => {
      if (building.id !== propertyId || building.lifetime) return building;
      if (term === "lifetime") return { ...building, lifetime: true };
      const today = now.toISOString();
      return { ...building, endsAt: addPracticeMonths(building.endsAt > today ? building.endsAt : today, term) };
    }),
  });
}

