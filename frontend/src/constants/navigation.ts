export type TabId = "home" | "movies" | "savings" | "games" | "explore";

export interface TabDefinition {
  id: TabId;
  label: string;
  shortLabel: string;
  icon: "home" | "film" | "piggy" | "trophy" | "compass";
}

export const APP_TABS: TabDefinition[] = [
  { id: "home", label: "Bizim Sayfamız", shortLabel: "Biz", icon: "home" },
  { id: "movies", label: "İzleyeceklerimiz", shortLabel: "İzle", icon: "film" },
  { id: "savings", label: "Ortak Kumbara", shortLabel: "Kumbara", icon: "piggy" },
  { id: "games", label: "Tatlı Yarışlar", shortLabel: "Yarış", icon: "trophy" },
  { id: "explore", label: "Birlikte Keşfet", shortLabel: "Keşfet", icon: "compass" },
];
