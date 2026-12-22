// Optional link to the Vexora Registration Desk (the companion app where squads, duos and players enter tournaments).
export function registrationUrl(): string | null {
  const value = process.env.REGISTRATION_URL?.trim();
  return value && /^https:\/\//.test(value) ? value : null;
}
