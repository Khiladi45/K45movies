import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { createMMKV } from "react-native-mmkv";
import { AVATAR_IDS, presetUri } from "@/lib/avatars";

const mmkv = createMMKV();

const zustandMMKVStorage = {
  setItem: (name: string, value: string) => mmkv.set(name, value),
  getItem: (name: string) => mmkv.getString(name) ?? null,
  removeItem: (name: string) => mmkv.remove(name),
};

export type Profile = {
  id: string;
  name: string;
  avatarUri: string;
  isCustom?: boolean;
  createdAt: number;
};

type ProfileState = {
  profiles: Profile[];
  activeProfileId: string | null;
  addProfile: (data: Omit<Profile, "id" | "createdAt">) => Profile;
  updateProfile: (
    id: string,
    data: Partial<Omit<Profile, "id" | "createdAt">>,
  ) => void;
  deleteProfile: (id: string) => void;
  setActiveProfile: (id: string) => void;
  getActiveProfile: () => Profile | null;
};

export const useProfileStore = create<ProfileState>()(
  persist(
    (set, get) => ({
      profiles: [],
      activeProfileId: null,

      addProfile: (data) => {
        const newProfile: Profile = {
          ...data,
          id: `profile_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          createdAt: Date.now(),
        };
        set((state) => {
          const profiles = [...state.profiles, newProfile];
          const isFirst = state.profiles.length === 0;
          return {
            profiles,
            activeProfileId: isFirst ? newProfile.id : state.activeProfileId,
          };
        });
        return newProfile;
      },

      updateProfile: (id, data) =>
        set((state) => ({
          profiles: state.profiles.map((p) =>
            p.id === id ? { ...p, ...data } : p,
          ),
        })),

      deleteProfile: (id) =>
        set((state) => {
          const profiles = state.profiles.filter((p) => p.id !== id);
          let activeProfileId = state.activeProfileId;
          if (activeProfileId === id) {
            activeProfileId = profiles[0]?.id || null;
          }
          return { profiles, activeProfileId };
        }),

      setActiveProfile: (id) => set({ activeProfileId: id }),

      getActiveProfile: () => {
        const state = get();
        return (
          state.profiles.find((p) => p.id === state.activeProfileId) || null
        );
      },
    }),
    {
      name: "k45-profile-storage",
      storage: createJSONStorage(() => zustandMMKVStorage),
    },
  ),
);

/** Movie characters drawn by ProfileAvatar. */
export const PRESET_AVATARS = AVATAR_IDS.map(presetUri);
