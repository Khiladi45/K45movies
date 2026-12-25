import { create } from "zustand";
import type { DragoTvCategory, DragoTvProviderId } from "./providers";

type DragoTvFilterState = {
  selectedProvider: DragoTvProviderId | "all";
  selectedCategory: DragoTvCategory;
  setSelectedProvider: (provider: DragoTvProviderId | "all") => void;
  setSelectedCategory: (category: DragoTvCategory) => void;
  reset: () => void;
};

export const useDragoTvFilterStore = create<DragoTvFilterState>((set) => ({
  selectedProvider: "all",
  selectedCategory: "All",
  setSelectedProvider: (selectedProvider) => set({ selectedProvider }),
  setSelectedCategory: (selectedCategory) => set({ selectedCategory }),
  reset: () => set({ selectedProvider: "all", selectedCategory: "All" }),
}));
