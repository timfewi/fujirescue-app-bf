const name = "fuji_choices_v2";
export const purposes = ["history", "contacts", "preferences", "wallet"] as const;
type Purpose = (typeof purposes)[number];

export function choices() {
  try {
    const value = document.cookie
      .split("; ")
      .find((field) => field.startsWith(name + "="))
      ?.split("=")[1];
    if (value && /^[01]{4}$/.test(value)) return value;
  } catch {
    // A blocked cookie leaves optional storage off.
  }
}

export function allows(purpose: Purpose) {
  return choices()?.[purposes.indexOf(purpose)] === "1";
}

export function saveChoices(value: string) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  try {
    document.cookie = name + "=" + value + "; Path=/; Max-Age=2592000; SameSite=Lax" + secure;
    return choices() === value;
  } catch {
    return false;
  }
}
