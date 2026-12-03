import Link from "next/link";
import about from "@/data/about.json";
import team from "@/data/team.json";
import { RoomCarousel } from "@/components/about/RoomCarousel";
import { StorySticker } from "@/components/about/StorySticker";
import { NoteNumber, StoryText } from "@/components/about/NoteNumber";
import { NoteText } from "@/components/about/NoteText";
import { ServiceText } from "@/components/about/ServiceText";
import { TeamBarsMobile } from "./TeamBarsMobile";

const nameOf = (slug: string) => team.find((p) => p.slug === slug)?.name ?? slug;
// Story on a phone: one continuous text, no space
// between paragraphs, same size and leading throughout. A new paragraph only shows by where it starts:
// the blocks alternate full width / inset one column, and each first line is indented on the grid.
//   intro        full width, first line in 1 col
//   paragraph 1  inset 1 col (284.8 wide), first line in 1 more col
//   paragraph 2  full width, first line in 2 cols
// The notes leave the flow and sit together under it.
const STORY = [
  { inset: 0, indent: 1 },
  { inset: 1, indent: 1 },
  { inset: 0, indent: 2 },
];
const block = (k: number) => {
  const { inset, indent } = STORY[Math.min(k, STORY.length - 1)];
  return { marginLeft: `calc(var(--grid-step) * ${inset})`, textIndent: `calc(var(--grid-step) * ${indent})` };
};

/**
 * About on a phone. Story in Junicode 26 (a step under the 28 it had, with the desktop) as one continuous text
 * (STORY above), the sticker held on screen, the snow globe, services as name over description, the room banner, the team bars
 * that open as they cross the middle, then "work together?" on one screen with a CONTACT US chip.
 */
export function AboutMobile() {
  const { story, services } = about;
  const cards = about.team.rows.flat().map((c) => ({ ...c, name: nameOf(c.slug) }));
  return (
    <main className="bg-bg">
      <div className="relative">
        {/* The sticker at 60 %, resting in the intro's first-line indent (col 1), held at 14 % of the
            screen and riding over the story like desktop. */}
        <StorySticker src={story.sticker.src} width={72} height={31} top={170} left={16} hold="14%" />
        {/* Top padding 324. Phone: one continuous text, margin to margin, the notes together under it. */}
        <section className="flex flex-col px-margin pt-[324px]">
          <p className="font-serif text-[26px] leading-none" style={block(0)}>
            {story.intro}
          </p>
          {story.paragraphs.map((p, i) => (
            <p key={p.note.n} className="font-serif text-[26px] leading-none tablet:hidden" style={block(i + 1)}>
              <StoryText text={p.text} />
            </p>
          ))}
          <div className="mt-8 flex flex-col gap-3 tablet:hidden">
            {story.paragraphs.map((p) => (
              <aside key={p.note.n} className="t-body-sm flex w-span-3 gap-2">
                <NoteNumber n={p.note.n} className="shrink-0" />
                <span>
                  <NoteText text={p.note.text} photo={"photo" in p.note ? p.note.photo : undefined} />
                </span>
              </aside>
            ))}
          </div>
          {/* Tablet: the desktop layout on 8 columns. Each paragraph on the right (paragraph 1 cols 3 to 8,
              paragraph 2 cols 4 to 8, first line indented one column), its note on the left beside it. */}
          {story.paragraphs.map((p, i) => (
            <div key={p.note.n} className={`hidden w-full justify-between tablet:flex ${i === 0 ? "items-end" : "items-center"}`}>
              <aside className="t-body-sm flex w-span-2 shrink-0 gap-2">
                <NoteNumber n={p.note.n} className="shrink-0" />
                <span className="min-w-0">
                  <NoteText text={p.note.text} photo={"photo" in p.note ? p.note.photo : undefined} />
                </span>
              </aside>
              <p className={`indent-col shrink-0 font-serif text-[26px] leading-none ${i === 0 ? "w-span-6" : "w-span-5"}`}>
                <StoryText text={p.text} />
              </p>
            </div>
          ))}
        </section>
        {/* Phone: the globe on cols 2 to 5, its note under it on the margin. */}
        <div className="relative h-[360px] tablet:hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={story.globe.src}
            alt={story.globe.alt}
            width={story.globe.width}
            height={story.globe.height}
            className="absolute top-12 left-col-2 h-auto w-span-4"
          />
          <aside className="t-body-sm absolute bottom-6 left-margin flex w-span-3 gap-2">
            <NoteNumber n={story.globe.note.n} className="shrink-0" />
            <span>{story.globe.note.text}</span>
          </aside>
        </div>
        {/* Tablet: like desktop, the globe with its note right beside it, level with its top (globe cols 3 to 6,
            note cols 7 and 8: one column is too narrow for the note on 8 columns). */}
        <div className="hidden grid-cols-8 gap-x-gutter px-margin pt-20 pb-20 tablet:grid">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={story.globe.src}
            alt={story.globe.alt}
            width={story.globe.width}
            height={story.globe.height}
            className="col-span-4 col-start-3 h-auto w-full"
          />
          <aside className="t-body-sm col-span-2 col-start-7 flex gap-2 self-start">
            <NoteNumber n={story.globe.note.n} className="shrink-0" />
            <span className="min-w-0">{story.globe.note.text}</span>
          </aside>
        </div>
      </div>

      {/* Services: the label, then each service as its name (condensed serif caps) over its note, all centred. */}
      <section className="border-t border-neutral-1000 px-margin pt-margin pb-20">
        <h2 className="t-eyebrow pb-8 text-center">{services.label}</h2>
        <ul className="flex flex-col">
          {services.items.map(([name, note], i) => (
            <li key={name} className={`flex flex-col items-center gap-3 py-4 text-center ${i < services.items.length - 1 ? "border-b border-neutral-1000" : ""}`}>
              <span className="font-serif text-[20px] leading-none uppercase [font-stretch:87.5%]">{name}</span>
              <span className="font-sans text-[16px] leading-[1.15] font-bold text-balance tablet:max-w-[calc(6*var(--grid-step))]">
                <ServiceText text={note} />
              </span>
            </li>
          ))}
        </ul>
      </section>

      <RoomCarousel items={about.roomCarousel.items} />

      {/* The team title spread over the 358, the bars under it. */}
      <section className="flex flex-col gap-4 px-margin pt-20 pb-20">
        {/* Neue Haas bold caps like the desktop title, at the phone's 20 (half the desktop 40, like the names). */}
        <h2 className="flex justify-between font-sans text-[20px] leading-none font-bold uppercase">
          {about.team.label.split(" ").map((w) => (
            <span key={w}>{w}</span>
          ))}
        </h2>
        <TeamBarsMobile cards={cards} />
      </section>

      {/* The question in Mobile/Line (40) and a pink CONTACT US chip, on one full screen (100vh); the
          whole screen links. The team above ends on an 80 padding, like its 80 top. */}
      <Link href={about.contact.href} className="flex h-(--vh) flex-col items-center justify-center gap-6 px-margin">
        <div className="flex w-span-4 flex-col items-center text-center">
          <h2 className="font-serif text-[26px] leading-none text-balance">{about.contact.title}</h2>
          <p className="font-serif text-[26px] leading-none">{about.contact.line}</p>
          <p className="t-mini mt-3 normal-case">{about.contact.aside}</p>
        </div>
        <span className="chip bg-pink">{about.contact.cursor}</span>
      </Link>
    </main>
  );
}
