import type { Metadata } from "next";
import index from "@/data/index.json";
import projects from "@/data/projects.json";
import { toGridTile } from "@/lib/grid";
import { placeArchive } from "@/lib/layout";
import { IndexView, type Tile } from "@/components/index/IndexView";
import { ArchiveMobile } from "@/components/mobile/ArchiveMobile";
import { ByDevice } from "@/components/mobile/ByDevice";

export const metadata: Metadata = { title: "Archive" };

/** Archive: every project in one place. Phone: ArchiveMobile. */
export default function ArchivePage() {
  // Placement comes from the designed field (lib/layout), the labels from Strapi. A project
  // published without a measured spot is placed automatically, so it is never missing from here.
  const { tiles: at, field } = placeArchive(index.tiles.map((t) => t.slug));
  const tiles = index.tiles
    .map((t) => {
      const p = projects.find((x) => x.slug === t.slug);
      // 9-col grid: thumbnails 2 / 3 / 4 columns wide (lib/grid).
      return p ? (toGridTile({ ...p, short: t.title, label: t.title, client: t.client, ...at[t.slug] }) as Tile) : null;
    })
    .filter((t): t is Tile => t !== null);
  return <ByDevice desktop={<IndexView tiles={tiles} field={field} />} phone={<ArchiveMobile tiles={tiles} field={field} />} />;
}
