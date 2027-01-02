import { ChartIcon, DocumentIcon, GalleryIcon, LayersIcon, type Icon } from "@/components/icons";

export const WHATS_NEW_ICONS: Record<"series" | "templates" | "numbers" | "photos", Icon> = {
  series: LayersIcon,
  templates: DocumentIcon,
  numbers: ChartIcon,
  photos: GalleryIcon,
};
