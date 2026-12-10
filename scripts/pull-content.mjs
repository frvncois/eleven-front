/**
 * Pulls every page's content out of Strapi and writes data/*.json, the shapes the components
 * already import. Layout geometry is NOT in Strapi — it lives in lib/layout.ts and is joined to
 * this content by slug or by order. Sizes that are only a file's own pixel dimensions are read off
 * the uploaded media here, so replacing a picture keeps its proportions. Runs as `prebuild`, so a Vercel build always ships the published content and
 * Strapi is never in a visitor's path.
 *
 *   STRAPI_URL=https://… node scripts/pull-content.mjs
 *
 * Media comes back as absolute Strapi Cloud URLs (see next.config.ts remotePatterns).
 * data/ is generated: never hand-edit it, edit the content in Strapi.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

/**
 * The CMS. `STRAPI_URL` overrides it — point it at a local Strapi while working on content types.
 * The default is the live one, whose content is public and read-only, so every environment builds
 * with no configuration: a preview, a fresh clone, a new Vercel project, a machine with no .env.
 * It used to default to localhost, which a build host cannot see, so a missing variable failed the
 * deploy instead of just building the live content.
 */
const STRAPI = (process.env.STRAPI_URL ?? "https://natural-ants-cc1b2d769b.strapiapp.com").replace(/\/$/, "");
// A blank or whitespace-only value is no token: send nothing rather than an empty Bearer.
const TOKEN = process.env.STRAPI_API_TOKEN?.trim() || undefined;
const OUT = path.resolve(import.meta.dirname, "../data");

/**
 * A field this script populates that the Strapi it is talking to does not have yet. Strapi answers an
 * unknown populate key with a hard `400 ValidationError` ("Invalid key hoverSound"), so the whole
 * build used to stop on it — and it is the normal state of things between deploys: the front ships
 * the new field's populate before the back's schema is live, or a preview builds against an older
 * Strapi. `api()` drops that one key and asks again, so the pull writes the file without it (every
 * consumer already treats these as optional) and says so in the log instead of failing the build.
 *
 * `people → 400 Invalid key hoverSound` is the back waiting to be deployed, not a bug in the query.
 */
const dropKey = (params, key) =>
  Object.fromEntries(Object.entries(params).filter(([k]) => !k.includes(`[${key}]`)));

/** The invalid populate key a 400 names, or null when the 400 is about something else. */
const invalidKey = (body) => {
  try {
    const { error } = JSON.parse(body);
    if (error?.name !== "ValidationError" || error?.details?.source !== "query") return null;
    return error.details.key ?? null;
  } catch {
    return null;
  }
};

async function api(endpoint, params = {}, dropped = []) {
  const url = new URL(`${STRAPI}/api/${endpoint}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  let res;
  try {
    res = await fetch(url, {
      headers: { ...(TOKEN && { Authorization: `Bearer ${TOKEN}` }) },
    });
  } catch (cause) {
    // `fetch failed` on its own says nothing about which host was unreachable.
    throw new Error(
      `could not reach Strapi at ${STRAPI} (${cause.message}).\n` +
        `STRAPI_URL must point at a Strapi this machine can open — a build host cannot see localhost.`,
      { cause },
    );
  }
  if (res.status === 401 && TOKEN) {
    // Strapi answers an invalid token with 401 instead of falling back to the Public role, so a bad
    // token is worse than none: the content types are publicly readable (eleven-back/src/index.ts).
    throw new Error(
      `${endpoint} → 401, so STRAPI_API_TOKEN is not a valid API token for ${STRAPI}.\n` +
        `It must be an API token (Strapi → Settings → API Tokens, read-only), not a transfer token.\n` +
        `The content is publicly readable, so unsetting STRAPI_API_TOKEN also fixes this.`,
    );
  }
  if (res.status === 400) {
    const body = await res.text();
    const key = invalidKey(body);
    // Only ever drop a key once, and only one this query actually asks for: anything else would
    // loop, or hide a 400 that is not about a field the schema is missing.
    if (key && !dropped.includes(key)) {
      const without = dropKey(params, key);
      if (Object.keys(without).length < Object.keys(params).length) {
        return api(endpoint, without, [...dropped, key]);
      }
    }
    throw new Error(`${endpoint} → 400 ${res.statusText}\n${body}`);
  }
  if (!res.ok) throw new Error(`${endpoint} → ${res.status} ${res.statusText}\n${await res.text()}`);
  const { data } = await res.json();
  if (!data) throw new Error(`${endpoint} returned no data — is it published?`);
  return data;
}

/** A media field → its absolute URL, or null. Strapi Cloud already returns absolute URLs. */
const url = (m) => (m?.url ? (m.url.startsWith("http") ? m.url : `${STRAPI}${m.url}`) : null);
/** A multiple-media audio field → its URLs (the takes), or null when the editor left it empty. */
const takesOf = (m) => {
  const urls = (m ?? []).map(url).filter(Boolean);
  return urls.length ? urls : null;
};
/**
 * Strapi leaves a `uid` null when nobody pressed Generate, and the whole site is keyed by slug — so
 * one entry without one made `slug` `string | null` in `data/*.json` (which is what types the app)
 * and the Vercel build failed its type check. Fill it from the title instead: the entry publishes.
 */
const slugify = (text, id) =>
  (text ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || `entry-${id}`;
const withSlugs = (entries) =>
  entries.map((e) => (e.slug ? e : { ...e, slug: slugify(e.title ?? e.name, e.id) }));

/** An image's own pixel size, which Strapi stores on the upload — ask for `DIMS` in the populate. */
const dims = (m, where) => {
  if (!m?.width || !m?.height) throw new Error(`${where}: the image has no width/height on the upload`);
  return { width: m.width, height: m.height };
};
/** `fields` for an image we need the URL and the proportions of. */
const IMAGE_FIELDS = (p) => ({ [`${p}[fields][0]`]: "url", [`${p}[fields][1]`]: "width", [`${p}[fields][2]`]: "height" });
/**
 * Drop the `id` Strapi puts on every component, for the few groups passed through whole.
 * Never do this by walking the tree: Legal's sections carry an `id` of their own (the `#privacy`
 * anchor and their React key), and a blanket strip eats it.
 */
const noId = (o) => {
  if (!o) return o;
  const rest = { ...o };
  delete rest.id;
  delete rest.documentId;
  return rest;
};

// Every project, with the two components the pages need. pageSize covers the 66 in one request.
const PROJECT_POPULATE = {
  "pagination[pageSize]": "200",
  "populate[poster][fields][0]": "url",
  "populate[mixer][fields][0]": "slug",
  "populate[archiveTile]": "true",
  sort: "order:asc",
};

async function main() {
  await mkdir(OUT, { recursive: true });
  const written = [];
  const write = async (name, value) => {
    await writeFile(path.join(OUT, name), JSON.stringify(value, null, 2) + "\n");
    written.push(name);
  };

  // ---------- people / team.json ----------
  const people = withSlugs(await api("people", {
    "pagination[pageSize]": "100",
    sort: "order:asc",
    "populate[photo][fields][0]": "url",
    "populate[icon][populate][white][fields][0]": "url",
    "populate[icon][populate][black][fields][0]": "url",
    "populate[teamBar][populate][roles]": "true",
    // A mixer's own two sounds — hovering it in the nav submenu, and the sweep that lands on its page.
    "populate[hoverSound][fields][0]": "url",
    "populate[transitionSound][fields][0]": "url",
  }));

  await write(
    "team.json",
    people.map((p) => ({
      slug: p.slug,
      name: p.name,
      role: p.role,
      email: p.email,
      instagram: p.instagram,
      linkedin: p.linkedin,
      isMixer: p.isMixer,
      order: p.order,
      photo: url(p.photo),
      icon: p.icon ? { name: p.icon.name, white: url(p.icon.white), black: url(p.icon.black) } : null,
      // Null where the editor left the field empty; lib/sound.ts then plays the bundled kit.
      hoverSound: takesOf(p.hoverSound),
      transitionSound: takesOf(p.transitionSound),
    })),
  );

  // ---------- projects.json ----------
  const projects = withSlugs(await api("projects", PROJECT_POPULATE));
  const toProject = (p) => ({
    agency: p.agency,
    client: p.client,
    description: p.description,
    director: p.director,
    duration: p.duration,
    kind: p.kind,
    mixer: p.mixer?.slug ?? null,
    onLanding: p.onLanding,
    poster: url(p.poster),
    previewStart: p.previewStart,
    production: p.production,
    short: p.short,
    slug: p.slug,
    title: p.title,
    vimeo: p.vimeo,
    vimeoId: p.vimeoId,
  });

  // Spots grouped by mixer (roster order), then longform — the order the hand-written file had.
  // Only the order *within* each group is load-bearing (lib/content spotsOf filters, keeping order).
  const mixerOrder = people.filter((p) => p.isMixer).map((p) => p.slug);
  const spots = mixerOrder.flatMap((slug) =>
    projects.filter((p) => p.kind === "spot" && p.mixer?.slug === slug).sort((a, b) => a.order - b.order),
  );
  const longform = projects.filter((p) => p.kind === "longform").sort((a, b) => a.order - b.order);
  // Anything the two groups did not catch — a spot whose mixer is empty or is not one of the six, a
  // `kind` neither spot nor longform — goes on the end instead of stopping the build. It is still in
  // `projects.json`, so its own page works; only its place in the roster order is a guess.
  const grouped = new Set([...spots, ...longform].map((p) => p.slug));
  const leftover = projects.filter((p) => !grouped.has(p.slug)).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  await write("projects.json", [...spots, ...longform, ...leftover].map(toProject));

  // ---------- index.json (archive) ----------
  // The tile's labels and its order; where it sits is lib/layout's `placeArchive` — a designed spot
  // by slug, or an automatic one in this order for anything published without one.
  // `archiveTile.order` is optional: a tile that has one keeps its place, and the rest fall in
  // newest first (by `createdAt`) after every ordered tile.
  const ordered = (p) => typeof p.archiveTile.order === "number";
  const byTile = (a, b) => {
    if (ordered(a) && ordered(b)) return a.archiveTile.order - b.archiveTile.order;
    // An ordered tile keeps its place ahead of the unordered ones; two unordered go newest first.
    if (ordered(a) !== ordered(b)) return ordered(a) ? -1 : 1;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  };
  // The labels fall back to the project's own, so a tile half-filled in Strapi still reads as
  // something and these stay strings: `data/*.json` is what types the app, and a null here widens
  // the type and fails the build's type check (which is what one slug-less entry did once).
  const tiles = projects
    .filter((p) => p.archiveTile)
    .sort(byTile)
    .map((p) => ({
      slug: p.slug,
      title: p.archiveTile.label ?? p.short ?? p.title ?? p.slug,
      client: p.archiveTile.clientLabel ?? p.client ?? "",
    }));
  await write("index.json", { tiles });

  // ---------- site.json ----------
  const site = await api("site-setting", {
    // The logo's file and its two sounds. The whole group is optional.
    "populate[logo][populate][file][fields][0]": "url",
    "populate[logo][populate][hoverSound][fields][0]": "url",
    "populate[logo][populate][clickSound][fields][0]": "url",
    // The nav's own fields come back anyway; its two sounds are media, so they must be asked for.
    "populate[nav][populate][hoverSound][fields][0]": "url",
    "populate[nav][populate][transitionSound][fields][0]": "url",
    // The list/grid switch sounds, one per direction. The whole group is optional.
    "populate[sounds][populate][listToGrid][fields][0]": "url",
    "populate[sounds][populate][gridToList][fields][0]": "url",
    "populate[footer][populate][legal]": "true",
    "populate[footer][populate][credits]": "true",
    "populate[footer][populate][social]": "true",
    "populate[player]": "true",
    "populate[seo][populate]": "*",
  });
  const contact = await api("contact-page", {
    "populate[people]": "true",
    "populate[studio]": "true",
    "populate[reps]": "true",
    "populate[image][fields][0]": "url",
  });

  // Asking for `nav.sound` means a nested populate; a component's own fields still come back, but a
  // typo there would silently empty the nav instead of failing, so check before writing.
  if (site.nav.some((n) => !n.key || !n.label || !n.href)) {
    throw new Error("site nav: a link came back without its key / label / href — check the nav populate");
  }

  await write("site.json", {
    // The floss logo: its .lottie and the sounds hovering and clicking it make. Null where the editor
    // left a field empty — the site then keeps the logo bundled in public/icons and the kit's sounds.
    logo: {
      file: url(site.logo?.file),
      hoverSound: takesOf(site.logo?.hoverSound),
      clickSound: takesOf(site.logo?.clickSound),
    },
    // `key` and `platform` exist so code never matches on an editable label
    // (MenuCard used to branch on label === "Mixers" / "Instagram").
    // Each link's own two sounds — hovering it, and the sweep that lands on its page — null where
    // the editor left the field empty (lib/sound.ts then plays the kit bundled in public/sounds).
    nav: site.nav.map((n) => ({
      key: n.key,
      label: n.label,
      href: n.href,
      match: n.match,
      color: n.color,
      hoverSound: takesOf(n.hoverSound),
      transitionSound: takesOf(n.transitionSound),
    })),
    // The list/grid switch on the Mixer and Archive pages, one field per direction. Null where the
    // editor left it empty — lib/sound.ts then plays the kit's own explode / gather.
    sounds: {
      listToGrid: takesOf(site.sounds?.listToGrid),
      gridToList: takesOf(site.sounds?.gridToList),
    },
    contact: {
      title: contact.title,
      image: url(contact.image),
      imageAlt: contact.imageAlt,
      people: contact.people.map((p) => ({ name: p.name, role: p.role, email: p.email, phone: p.phone })),
      studio: {
        label: contact.studio.label,
        // Two fields in Strapi, an address block on the page.
        lines: [contact.studio.line1, contact.studio.line2],
        map: contact.studio.map,
        phone: contact.studio.phone,
      },
      reps: {
        label: contact.repsLabel,
        people: contact.reps.map((p) => ({ name: p.name, email: p.email, phone: p.phone })),
      },
    },
    footer: {
      copyright: site.footer.copyright,
      legal: site.footer.legal.map((l) => ({ label: l.label, href: l.href })),
      credits: {
        label: site.footer.creditsLabel,
        items: site.footer.credits.map((c) => ({ name: c.name, role: c.role, href: c.href })),
      },
      social: site.footer.social.map((s) => ({ platform: s.platform, label: s.label, href: s.href })),
    },
    player: { pause: site.player.pause, play: site.player.play, close: site.player.close },
    seo: {
      defaultTitle: site.seo.defaultTitle,
      titleTemplate: site.seo.titleTemplate,
      description: site.seo.description,
      siteName: site.seo.siteName,
      locale: site.seo.locale,
      themeColor: site.seo.themeColor,
    },
  });

  // ---------- home.json ----------
  const home = await api("home-page", {
    "populate[gate]": "true",
    "populate[reel][populate][src][fields][0]": "url",
    "populate[reel][populate][poster][fields][0]": "url",
    "populate[reelPhone][populate][src][fields][0]": "url",
    "populate[reelPhone][populate][poster][fields][0]": "url",
  });
  await write("home.json", {
    gate: {
      line: [home.gate.line1, home.gate.line2],
      cursor: home.gate.cursor,
      skip: home.gate.skip,
      hint: home.gate.hint,
      tap: home.gate.tap,
    },
    reel: {
      src: url(home.reel.src),
      poster: url(home.reel.poster),
      phone: { src: url(home.reelPhone.src), poster: url(home.reelPhone.poster) },
    },
  });

  // ---------- about.json ----------
  const about = await api("about-page", {
    ...IMAGE_FIELDS("populate[storyParagraphs][populate][note][populate][photo]"),
    "populate[sticker][populate][image][fields][0]": "url",
    ...IMAGE_FIELDS("populate[globe][populate][image]"),
    ...IMAGE_FIELDS("populate[globe][populate][note][populate][photo]"),
    "populate[services][populate][sounds][populate][files][fields][0]": "url",
    "populate[teamMembers][populate][person][fields][0]": "slug",
    // Each card's own hover sound; it also plays on the Mixers banner.
    "populate[teamMembers][populate][hoverSound][fields][0]": "url",
    "populate[rooms][populate][photo][fields][0]": "url",
    "populate[rooms][populate][audio][fields][0]": "url",
    "populate[contactCta]": "true",
  });

  const note = (n) =>
    n && {
      n: n.n,
      text: n.text,
      ...(n.photo && { photo: { src: url(n.photo), alt: n.photoAlt, ...dims(n.photo, `note ${n.n} photo`) } }),
    };

  /**
   * Rebuild the team bars as one flat list of cards, in the order the repeatable list is arranged in
   * Strapi — which is the order the About page and AboutMobile render them in. There is no row
   * grouping: the design shipped as full-width bars, one person each, and both consumers used to
   * flatten the rows away immediately. The component's `row` field went with it.
   *
   * Matched on `documentId`, never on slug: Strapi leaves a `uid` null until somebody presses
   * Generate, and `withSlugs` only fills that in on the `people` array — the copy of the person
   * nested under `teamMembers` keeps the null. Matching by slug therefore missed any person whose
   * slug had not been generated (`team member null has no teamBar`), so adding somebody in the admin
   * panel broke the Vercel build. `documentId` is on every entry, always, and unlike the numeric
   * `id` it is the same string for a document's draft and published rows.
   *
   * Nothing here throws. An editor saving a half-filled row — no person picked yet, or a Team Bar
   * component left empty — is a normal mid-edit state in the CMS, and it must not fail a deploy: the
   * row is skipped or defaulted, and the reason is logged.
   */
  const cards = [];
  for (const m of about.teamMembers) {
    const person =
      people.find((p) => m.person?.documentId && p.documentId === m.person.documentId) ??
      people.find((p) => m.person?.id != null && p.id === m.person.id) ??
      people.find((p) => m.person?.slug && p.slug === m.person.slug);
    if (!person) {
      console.warn(
        "about: skipping a team member card — " +
          (m.person
            ? `no person matches documentId ${m.person.documentId} (slug ${JSON.stringify(m.person.slug)})`
            : "no person is picked on it in Strapi"),
      );
      continue;
    }
    // A missing Team Bar is an empty component, not a broken entry: use the page's own ink on bg and
    // the person's single role, so the card renders and the editor can see what still needs colours.
    const bar = person.teamBar;
    if (!bar) console.warn(`about: ${person.slug} has no teamBar — falling back to ink on bg`);
    cards.push({
      slug: person.slug,
      // The card's header names the person; the roles come off their team bar.
      name: person.name,
      bg: bar?.bg ?? "bg",
      ink: bar?.ink ?? "ink",
      // The bar's roles are a repeater in Strapi; the cards want plain strings.
      roles: bar?.roles?.map((r) => r.label) ?? (person.role ? [person.role] : []),
      // Hovering the card, here and on the Mixers banner. Null = the kit's own plucks.
      hoverSound: takesOf(m.hoverSound),
    });
  }

  await write("about.json", {
    story: {
      intro: about.storyIntro,
      paragraphs: about.storyParagraphs.map((p) => ({ text: p.text, note: note(p.note) })),
      sticker: { src: url(about.sticker.image) },
      globe: {
        src: url(about.globe.image),
        alt: about.globe.alt,
        ...dims(about.globe.image, "the snow globe"),
        note: note(about.globe.note),
      },
    },
    services: {
      label: about.servicesLabel,
      items: about.services.map((s) => [s.name, s.note]),
      // Flattened back to the word → takes map ServiceText looks words up in.
      sounds: Object.fromEntries(
        about.services.flatMap((s) => s.sounds.map((snd) => [snd.word, snd.files.map(url)])),
      ),
    },
    team: { label: about.teamLabel, cards },
    roomCarousel: {
      // Card heights are the designed crops in lib/layout's ROOM_HEIGHTS, in this order.
      items: about.rooms.map((r) => ({
        room: r.name,
        photo: url(r.photo),
        preset: r.preset,
        audio: url(r.audio),
      })),
    },
    contact: {
      title: about.contactCta.title,
      line: about.contactCta.line,
      aside: about.contactCta.aside,
      cursor: about.contactCta.cursor,
      href: about.contactCta.href,
    },
  });

  // ---------- legal.json ----------
  const legal = await api("legal-page", { "populate[sections][populate][paragraphs]": "true" });
  await write("legal.json", {
    title: legal.title,
    sections: legal.sections.map((s) => ({
      id: s.sectionId,
      label: s.label,
      paragraphs: s.paragraphs.map((p) => p.text),
      ...(s.note && { note: s.note }),
    })),
  });

  // ---------- longform.json ----------
  const lf = await api("longform-page", { "populate[films][populate][project][fields][0]": "slug" });
  await write("longform.json", {
    films: lf.films.map((f) => ({
      slug: f.project.slug,
      label: f.label,
      color: f.color,
      ...(f.objectPosition && { position: f.objectPosition }),
    })),
  });

  // ---------- party.json ----------
  const party = await api("party-mode", {
    // The track the party plays while it is open. Optional.
    "populate[audio][fields][0]": "url",
    ...IMAGE_FIELDS("populate[items][populate][image]"),
    "populate[items][populate][video][fields][0]": "url",
    "populate[items][populate][audio][fields][0]": "url",
  });
  await write("party.json", {
    // Where each picture sits and how wide it runs is lib/layout's PARTY_PLACEMENT, in this order;
    // the picture's own size rides along so the shape follows whatever is uploaded.
    items: party.items.map((i, n) => {
      const { width, height } = dims(i.image, `party item ${n + 1}`);
      return { image: url(i.image), bg: i.bg, imageWidth: width, imageHeight: height, video: url(i.video), audio: url(i.audio) };
    }),
    // Starts with the party and stops with it; null where the editor uploaded none.
    audio: url(party.audio),
    ariaLabel: party.ariaLabel,
    closeCursor: party.closeCursor,
  });

  // ---------- ui.json ----------
  const ui = await api("ui-label", { populate: "*" });
  await write("ui.json", {
    views: noId(ui.views),
    dock: noId(ui.dock),
    gate: noId(ui.gate),
    cursors: noId(ui.cursors),
    credits: noId(ui.credits),
    player: noId(ui.player),
    regions: noId(ui.regions),
    notFound: noId(ui.notFound),
    errorPage: noId(ui.errorPage),
  });

  console.log(`pulled ${written.length} files from ${STRAPI}:\n  ${written.join("\n  ")}`);
}

main().catch((e) => {
  console.error(`\ncontent pull failed: ${e.message}\n`);
  process.exit(1);
});
