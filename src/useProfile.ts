import { useState } from "react";

export interface Profile {
  name: string;
  country: string;
  /** Shown next to the name in the league, with the country flag. */
  city: string;
  timezone: string;
  avatar: string | null;
}

const KEY = "mizan-profile";
const empty = (): Profile => ({
  name: "",
  country: "",
  city: "",
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  avatar: null,
});

const load = (): Profile => {
  try {
    return { ...empty(), ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return empty();
  }
};

export function useProfile() {
  const [profile, setProfile] = useState<Profile>(load);
  const save = (next: Profile) => {
    setProfile(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {}
  };
  return { profile, save };
}
