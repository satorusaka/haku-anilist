var __module = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all2) => {
    for (var name2 in all2)
      __defProp(target, name2, { get: all2[name2], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // src/module.ts
  var module_exports = {};
  __export(module_exports, {
    browse: () => browse,
    calendar: () => calendar,
    catalog: () => catalog,
    invoke: () => invoke,
    refresh: () => refresh,
    report: () => report,
    resolve: () => resolve
  });

  // node_modules/haku-sdk/lib/chunk-M73TU4LD.js
  var sandboxUnavailableModules = [
    "assert",
    "async_hooks",
    "buffer",
    "child_process",
    "cluster",
    "crypto",
    "dgram",
    "diagnostics_channel",
    "dns",
    "domain",
    "events",
    "fs",
    "fs/promises",
    "http",
    "http2",
    "https",
    "inspector",
    "module",
    "net",
    "os",
    "path",
    "perf_hooks",
    "process",
    "querystring",
    "readline",
    "repl",
    "stream",
    "string_decoder",
    "sys",
    "timers",
    "tls",
    "trace_events",
    "tty",
    "url",
    "util",
    "v8",
    "vm",
    "wasi",
    "worker_threads",
    "zlib"
  ];
  var builtins = new RegExp(`^(node:.*|${sandboxUnavailableModules.map((name2) => name2.replace("/", "\\/")).join("|")})(\\/.*)?$`);
  function defineRuntimeModule(module) {
    return module;
  }

  // src/anilist.ts
  var second = 1e3;
  var minute = 60 * second;
  var hour = 60 * minute;
  var day = 24 * hour;
  var url = "https://graphql.anilist.co";
  var date = "{ year month day }";
  var media = `id type title { romaji english native } format status isAdult genres popularity averageScore episodes chapters volumes duration startDate ${date} coverImage { large }`;
  var going = `${media} nextAiringEpisode { episode airingAt } bannerImage`;
  var entry = `id status progress score repeat updatedAt createdAt startedAt ${date} completedAt ${date}`;
  var Missing = class extends Error {
  };
  var refusals = /* @__PURE__ */ new WeakSet();
  var isRefusal = (error) => typeof error === "object" && error !== null && refusals.has(error);
  var Busy = class extends Error {
  };
  var waitUntil;
  async function ask(ctx, query, variables = {}) {
    waitUntil ??= await ctx.store.get("waitUntil") ?? 0;
    if (ctx.now() < waitUntil) throw new Busy("AniList asked Haku to wait before asking again.");
    const response = await ctx.fetch(url, {
      method: "POST",
      body: JSON.stringify({ query, variables }),
      headers: { "Content-Type": "application/json", Accept: "application/json", ...ctx.hasSecret("token") ? { Authorization: `Bearer ${ctx.secret("token")}` } : {} }
    });
    if (response.status === 429) {
      waitUntil = ctx.now() + (Number(response.headers["retry-after"]) || 60) * second;
      await ctx.store.set("waitUntil", waitUntil);
      throw new Busy("AniList gets too many requests from here. Haku asks again in a minute.");
    }
    const answer = await response.json().catch(() => void 0);
    const problem = answer?.errors?.[0]?.message;
    if (ctx.hasSecret("token") && (response.status === 401 || problem === "Invalid token")) {
      const refusal = ctx.keyRejected("AniList doesn\u2019t accept this token. They last a year.");
      refusals.add(refusal);
      throw refusal;
    }
    if (problem === "Private User") throw new Error("This profile is private. Add a token to show it.");
    if (response.status === 404) throw new Missing("AniList can\u2019t find this.");
    if (!response.ok || !answer?.data) throw new Error(problem ? `AniList says: ${problem.slice(0, 120)}` : `AniList answered ${response.status}.`);
    return answer.data;
  }
  var kept = /* @__PURE__ */ new Map();
  var pending = /* @__PURE__ */ new Map();
  var callMs = 15 * second;
  async function keep(ctx, key, age, load2) {
    const old = kept.get(key);
    if (old && ctx.now() - old.at < age) return old.value;
    const asked = pending.get(key);
    let loading = asked && ctx.now() - asked.at < callMs ? asked.loading : void 0;
    if (!loading) {
      const mine = load2().then((value) => {
        kept.set(key, { at: ctx.now(), value });
        return value;
      }, (error) => {
        if (!old || isRefusal(error)) throw error;
        old.at = ctx.now() - age + minute;
        return old.value;
      }).finally(() => {
        if (pending.get(key)?.loading === mine) pending.delete(key);
      });
      pending.set(key, { at: ctx.now(), loading: mine });
      loading = mine;
    }
    return loading;
  }
  var forget = (start) => {
    for (const key of kept.keys()) if (key.startsWith(start)) kept.delete(key);
  };
  var signedIn = (ctx) => ctx.hasSecret("token");
  function person(ctx) {
    const own = signedIn(ctx), name2 = ctx.settings.username.trim().replace(/^@/, "");
    return keep(ctx, `person:${own}:${name2}`, 30 * minute, async () => {
      const fields = "id name options { titleLanguage } mediaListOptions { scoreFormat } statistics { anime { count minutesWatched episodesWatched meanScore } manga { count chaptersRead volumesRead } } stats { activityHistory { date amount } }";
      try {
        return own ? (await ask(ctx, `{ Viewer { ${fields} } }`)).Viewer : (await ask(ctx, `query ($name: String) { User(name: $name) { ${fields} } }`, { name: name2 })).User;
      } catch (error) {
        throw error instanceof Missing ? new Error(`AniList knows nobody called ${name2}.`) : error;
      }
    });
  }
  function titleOf(title, who) {
    const language = who.options?.titleLanguage.split("_")[0].toLowerCase();
    return ((language && title[language]) ?? title.romaji ?? title.english ?? title.native ?? "Untitled").slice(0, 80);
  }
  var active = ["CURRENT", "REPEATING", "PLANNING", "PAUSED"];
  var done = ["COMPLETED", "DROPPED"];
  var chunk = 500;
  var halfway = /* @__PURE__ */ new Map();
  async function readLists(ctx, type, statuses, pages = Infinity) {
    const { id: id2 } = await person(ctx), key = `${type}:${statuses.join()}`;
    const { page: from, found } = halfway.get(key) ?? { page: 1, found: /* @__PURE__ */ new Map() };
    halfway.delete(key);
    const fields = statuses === active ? going : `${media} nextAiringEpisode { episode airingAt }`, relations = type === "ANIME" ? "relations { edges { relationType node { id type status } } }" : "";
    for (let page = from, more = true; more; page++) {
      if (page - from >= pages) {
        halfway.set(key, { page, found });
        throw new Error("Still reading a long list. The rest comes with the next refresh.");
      }
      const { MediaListCollection: lists } = await ask(
        ctx,
        `query ($id: Int, $type: MediaType, $in: [MediaListStatus], $page: Int) { MediaListCollection(userId: $id, type: $type, status_in: $in, chunk: $page, perChunk: ${chunk}) { hasNextChunk lists { name isCustomList entries { ${entry} media { ${fields} ${relations} } } } } }`,
        { id: id2, type, in: statuses, page }
      );
      for (const { name: name2, isCustomList, entries } of lists.lists) for (const one of entries) {
        if (one.media.isAdult) continue;
        const known = found.get(one.id) ?? { ...one, custom: [] };
        if (isCustomList) known.custom.push(name2);
        found.set(one.id, known);
      }
      more = lists.hasNextChunk;
    }
    return [...found.values()];
  }
  async function current(ctx, type) {
    const key = `list:${type}:active`;
    const before = kept.get(key)?.value;
    const now = await keep(ctx, key, 5 * minute, () => readLists(ctx, type, active));
    if (before && before !== now) {
      const still = new Set(now.map(({ id: id2 }) => id2));
      if (before.some(({ id: id2 }) => !still.has(id2))) forget(`list:${type}:done`);
    }
    return now;
  }
  var finished = (ctx, type, pages) => keep(ctx, `list:${type}:done`, hour, () => readLists(ctx, type, done, pages));
  var pageOf = (ctx, field, variables = {}, declared = "") => ask(ctx, `${declared ? `query (${declared}) ` : ""}{ Page(perPage: 50) { ${field} } }`, variables).then(({ Page }) => Page);
  async function airing(ctx, shows, from, to) {
    if (!shows.length) return [];
    const found = [];
    for (let page = 1; page <= 4; page++) {
      const { Page } = await ask(
        ctx,
        `query ($in: [Int], $from: Int, $to: Int, $page: Int) { Page(page: $page, perPage: 50) { pageInfo { hasNextPage } airingSchedules(mediaId_in: $in, airingAt_greater: $from, airingAt_lesser: $to, sort: TIME) { id episode airingAt media { ${going} } } } }`,
        { in: shows, from: Math.floor(from / second) - 1, to: Math.floor(to / second), page }
      );
      found.push(...Page.airingSchedules);
      if (!Page.pageInfo.hasNextPage) break;
    }
    return found.filter(({ media: media2 }) => !media2.isAdult);
  }
  var popular = (ctx) => keep(ctx, "popular", 6 * hour, () => pageOf(ctx, "media(type: ANIME, status: RELEASING, sort: POPULARITY_DESC, isAdult: false) { id }").then(({ media: media2 }) => media2.map(({ id: id2 }) => id2)));
  function week(ctx, key, shows) {
    const today2 = Date.parse(ctx.time.midnight(ctx.time.date(ctx.now())));
    return keep(ctx, `week:${key}:${today2}:${[...shows].sort((a, b) => a - b).join()}`, 15 * minute, () => {
      forget(`week:${key}:`);
      return airing(ctx, shows, today2, today2 + 8 * day);
    });
  }
  var shelves = {
    trending: "Trending now",
    season: "This season",
    upcoming: "Next season",
    top: "Top rated",
    manga: "Popular manga",
    favourites: "My favourites"
  };
  function season(ctx, ahead) {
    const [year, month] = ctx.time.date(ctx.now()).split("-").map(Number);
    const quarter = Math.floor((month - 1) / 3) + ahead;
    return `season: ${["WINTER", "SPRING", "SUMMER", "FALL"][quarter % 4]}, seasonYear: ${year + Math.floor(quarter / 4)}`;
  }
  function onShelf(ctx, shelf2) {
    return keep(ctx, `shelf:${shelf2}`, hour, async () => {
      if (shelf2 === "favourites") {
        const { id: id2 } = await person(ctx);
        const { User } = await ask(ctx, `query ($id: Int) { User(id: $id) { favourites { anime(perPage: 25) { nodes { ${going} } } manga(perPage: 25) { nodes { ${going} } } } } }`, { id: id2 });
        return [...User.favourites.anime.nodes, ...User.favourites.manga.nodes].filter(({ isAdult }) => !isAdult);
      }
      const which = {
        trending: "type: ANIME, sort: TRENDING_DESC",
        season: `type: ANIME, ${season(ctx, 0)}, sort: POPULARITY_DESC`,
        upcoming: `type: ANIME, ${season(ctx, 1)}, sort: POPULARITY_DESC`,
        top: "type: ANIME, sort: SCORE_DESC",
        manga: "type: MANGA, sort: POPULARITY_DESC"
      }[shelf2];
      return (await pageOf(ctx, `media(${which}, isAdult: false) { ${going} }`)).media;
    });
  }
  var byId = (ctx, ids) => ids.length ? keep(ctx, `ids:${ids.join()}`, 6 * hour, () => {
    forget("ids:");
    return pageOf(ctx, `media(id_in: $in, sort: POPULARITY_DESC, isAdult: false) { ${going} }`, { in: ids }, "$in: [Int]").then(({ media: media2 }) => media2);
  }) : Promise.resolve([]);
  var about = (ctx, id2) => keep(ctx, `about:${id2}`, day, async () => {
    forget("about:");
    const { Media } = await ask(ctx, "query ($id: Int) { Media(id: $id) { description(asHtml: false) } }", { id: id2 });
    return (Media.description ?? "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>|[_*~]{2,}|~!|!~/g, "").replace(/\(Source:[^)]*\)|\[Written by[^\]]*\]/gi, "").replace(/&(amp|quot|#0?39);/g, (_, code) => ({ amp: "&", quot: '"' })[code] ?? "\u2019").replace(/\s+/g, " ").trim();
  });
  var birthdays = (ctx) => keep(ctx, `birthdays:${ctx.time.date(ctx.now())}`, 6 * hour, () => {
    forget("birthdays:");
    return pageOf(ctx, "characters(isBirthday: true, sort: FAVOURITES_DESC) { id name { userPreferred first } image { large } media(sort: POPULARITY_DESC, perPage: 1) { nodes { isAdult title { romaji english native } } } }").then(({ characters }) => characters.filter(({ media: { nodes: [from] } }) => from && !from.isAdult));
  });
  var following = (ctx) => keep(ctx, "following", 5 * minute, async () => {
    const { id: id2 } = await person(ctx);
    const { activities } = await pageOf(ctx, `activities(isFollowing: true, type: MEDIA_LIST, sort: ID_DESC) { ... on ListActivity { id status progress createdAt user { id name avatar { medium } } media { ${going} } } }`);
    return activities.filter(({ user, media: media2 }) => user && user.id !== id2 && media2 && !media2.isAdult);
  });
  var doer = "id type createdAt user { name avatar { medium } }";
  var notifications = (ctx) => keep(ctx, "notifications", 5 * minute, async () => {
    const people = ["FollowingNotification", "ActivityLikeNotification", "ActivityReplyNotification", "ActivityReplySubscribedNotification", "ActivityReplyLikeNotification", "ActivityMentionNotification", "ActivityMessageNotification", "ThreadCommentReplyNotification", "ThreadCommentMentionNotification", "ThreadCommentLikeNotification", "ThreadLikeNotification"];
    const { Viewer, Page } = await ask(
      ctx,
      `{ Viewer { unreadNotificationCount } Page(perPage: 30) { notifications(resetNotificationCount: false) { __typename ... on AiringNotification { id type createdAt episode media { ${going} } } ... on RelatedMediaAdditionNotification { id type createdAt media { ${going} } } ${people.map((name2) => `... on ${name2} { ${doer} }`).join(" ")} } } }`
    );
    return { unread: Viewer.unreadNotificationCount, items: Page.notifications.filter(({ id: id2, media: media2 }) => id2 && !media2?.isAdult) };
  });
  async function save(ctx, one, change) {
    const { SaveMediaListEntry: saved } = await ask(
      ctx,
      `mutation ($mediaId: Int, $progress: Int, $status: MediaListStatus, $repeat: Int, $startedAt: FuzzyDateInput, $completedAt: FuzzyDateInput) { SaveMediaListEntry(mediaId: $mediaId, progress: $progress, status: $status, repeat: $repeat, startedAt: $startedAt, completedAt: $completedAt) { ${entry} } }`,
      { mediaId: one.media.id, ...change }
    );
    Object.assign(one, saved);
    forget("person:");
    if (saved.status === "COMPLETED") forget(`list:${one.media.type}:`);
  }

  // src/capabilities.ts
  var capabilities_exports = {};
  __export(capabilities_exports, {
    activity: () => activity,
    birthdays: () => birthdays2,
    columns: () => columns,
    friends: () => friends,
    most: () => most,
    next: () => next,
    pick: () => pick,
    progress: () => progress,
    schedule: () => schedule,
    shelf: () => shelf,
    soon: () => soon,
    stats: () => stats,
    titles: () => titles,
    updates: () => updates
  });

  // node_modules/haku-sdk/lib/extension.js
  function defineCapability(definition) {
    return definition;
  }

  // src/capabilities.ts
  var number = { type: "number" };
  var flag = { type: "boolean" };
  var words = (maxLength = 80) => ({ type: "string", maxLength });
  var time = { type: "string", maxLength: 32 };
  var picture = { type: "string", maxLength: 160, format: "picture", nullable: true };
  var object = (properties, more = {}) => ({ type: "object", required: Object.keys(properties), properties, ...more });
  var list = (maxItems, items) => ({ type: "array", maxItems, items });
  var id = words(24);
  var define = (name2, report2, actions = {}) => defineCapability({ name: `satorusaka.anilist.${name2}.v1`, report: object(report2), actions });
  var most = { schedule: 60, progress: 40, shelf: 24, soon: 20, list: 36, covers: 24, friends: 20, updates: 20, birthdays: 12, genres: 4, weeks: 20, days: 7 };
  var columns = ["a", "b", "c", "d"];
  var rows = (cover2) => list(most.covers / columns.length, object({ id: words(4), ...Object.fromEntries(columns.map((key) => [key, object(cover2, { nullable: true })])) }));
  var next = define("next", { count: number, title: words(), note: words(), short: words(16), at: time, still: picture });
  var schedule = define("schedule", {
    count: number,
    today: number,
    /** `later` is any day after today. */
    items: list(most.schedule, object({ id, title: words(), note: words(32), at: time, poster: picture, later: flag }))
  });
  var progress = define("progress", {
    count: number,
    behind: number,
    /** `ready` has something to watch or read. `mark` is what the button sends: the title and the episode, so a tap can't count twice. */
    items: list(most.progress, object({ id, title: words(), note: words(48), next: words(8), mark: words(24), ready: flag, percent: number, poster: picture }))
  }, { watched: { args: object({ mark: words(24) }) } });
  var pick = define("pick", {
    count: number,
    title: words(),
    detail: words(),
    about: words(320),
    score: words(8),
    still: picture,
    poster: picture,
    /** The one title, as a list, because only a button on a list's row can name what it was drawn for. */
    items: list(1, object({ id, ready: flag }))
  }, { start: { args: object({ id }) }, again: { args: object({}) } });
  var cover = { id, title: words(), poster: picture, line: words(24) };
  var shelf = define("shelf", { label: words(24), count: number, title: words(), detail: words(), still: picture, items: list(columns.length, object(cover)), rows: rows(cover) });
  var soon = define("soon", { count: number, items: list(most.soon, object({ title: words(), detail: words(48), amount: words(8), unit: words(8), poster: picture })) });
  var stats = define("stats", {
    days: number,
    titles: number,
    episodes: number,
    score: number,
    chapters: number,
    volumes: number,
    series: number,
    genres: list(most.genres, object({ name: words(24), count: number, share: number }))
  });
  var activity = define("activity", {
    streak: number,
    week: number,
    weeks: list(most.weeks, object(Object.fromEntries(Array.from({ length: most.days }, (_, day3) => [`d${day3}`, { type: "integer", minimum: -1, maximum: 4 }]))))
  });
  var friends = define("friends", {
    count: number,
    person: words(32),
    title: words(),
    did: words(48),
    face: picture,
    still: picture,
    items: list(most.friends, object({ id, person: words(32), did: words(48), title: words(), at: time, face: picture, poster: picture }))
  });
  var updates = define("updates", {
    unread: number,
    count: number,
    items: list(most.updates, object({ id, title: words(), note: words(64), kind: { type: "string", maxLength: 8, enum: ["aired", "added", "like", "follow", "reply"] }, at: time, poster: picture }))
  });
  var birthdays2 = define("birthdays", { count: number, name: words(), from: words(), face: picture, items: list(most.birthdays, object({ id, name: words(), short: words(32), from: words(), face: picture })) });
  var titles = define("titles", {
    count: number,
    label: words(64),
    items: list(most.list, object({ id, title: words(), detail: words(64), progress: words(16), score: words(8), poster: picture })),
    rows: rows(cover)
  });

  // src/choices.ts
  var listStatuses = [
    { value: "current", label: "Watching" },
    { value: "repeating", label: "Rewatching" },
    { value: "planning", label: "Planning" },
    { value: "completed", label: "Completed" },
    { value: "paused", label: "Paused" },
    { value: "dropped", label: "Dropped" }
  ];
  var formats = [
    { value: "tv", label: "TV" },
    { value: "tv_short", label: "TV short" },
    { value: "movie", label: "Movie" },
    { value: "ova", label: "OVA" },
    { value: "ona", label: "ONA" },
    { value: "special", label: "Special" },
    { value: "music", label: "Music" },
    { value: "manga", label: "Manga" },
    { value: "novel", label: "Light novel" },
    { value: "one_shot", label: "One-shot" }
  ];
  var airingStates = [
    { value: "releasing", label: "Airing or ongoing" },
    { value: "finished", label: "Finished" },
    { value: "not_yet_released", label: "Not out yet" },
    { value: "hiatus", label: "On hiatus" },
    { value: "cancelled", label: "Cancelled" }
  ];

  // src/module.ts
  var second2 = 1e3;
  var minute2 = 60 * second2;
  var day2 = 24 * 60 * minute2;
  var iso = (seconds) => new Date(seconds * second2).toISOString();
  var short = (text, most2) => text.length > most2 ? `${text.slice(0, most2 - 1).trimEnd()}\u2026` : text;
  var months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  var weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var plural = (count, one) => `${count} ${one}${count === 1 ? "" : "s"}`;
  var dayNumber = (date2) => Math.round(Date.parse(`${date2}T00:00:00Z`) / day2);
  var today = (ctx) => dayNumber(ctx.time.date(ctx.now()));
  var fuzzy = (ctx) => {
    const [year, month, day3] = ctx.time.date(ctx.now()).split("-").map(Number);
    return { year, month, day: day3 };
  };
  var dated = ({ year, month, day: day3 }) => (year ?? 0) * 1e4 + (month ?? 0) * 100 + (day3 ?? 0);
  var formatNames = Object.fromEntries(formats.map(({ value, label }) => [value.toUpperCase(), label]));
  var formatOf = (media2) => media2.format ? formatNames[media2.format] ?? "Other" : media2.type === "ANIME" ? "Anime" : "Manga";
  var picture2 = (url2) => url2 && url2.length <= 160 ? url2 : null;
  var pictures = (media2) => ({ poster: picture2(media2.coverImage.large), still: picture2(media2.bannerImage) ?? picture2(media2.coverImage.large) });
  var dots = (...parts) => parts.filter(Boolean).join(" \xB7 ");
  var problems = /* @__PURE__ */ new Map();
  var started = false;
  var turn = 0;
  var watching = (entries) => entries.filter(({ status }) => status === "CURRENT" || status === "REPEATING");
  function out({ type, status, episodes, chapters, nextAiringEpisode }) {
    if (status === "NOT_YET_RELEASED") return 0;
    if (type === "MANGA") return status === "FINISHED" ? chapters : null;
    return nextAiringEpisode ? nextAiringEpisode.episode - 1 : status === "FINISHED" ? episodes : null;
  }
  var all = (media2) => media2.type === "ANIME" ? media2.episodes : media2.chapters;
  function when(ctx, seconds) {
    const date2 = ctx.time.date(seconds * second2), ahead = dayNumber(date2) - today(ctx);
    if (ahead <= 0) return "today";
    if (ahead === 1) return "tomorrow";
    return ahead < 7 ? weekdays[(/* @__PURE__ */ new Date(`${date2}T00:00:00Z`)).getUTCDay()] : `${Number(date2.slice(8))} ${months[Number(date2.slice(5, 7)) - 1].slice(0, 3)}`;
  }
  async function weekOf(ctx, key) {
    if (key === "popular") return week(ctx, key, await popular(ctx));
    const shows = watching(await current(ctx, "ANIME")).map(({ media: media2 }) => media2).filter(({ status }) => status !== "FINISHED");
    return week(ctx, key, shows.map(({ id: id2 }) => id2));
  }
  async function nextReport(ctx, who) {
    const shows = watching(await current(ctx, "ANIME")).map(({ media: media2 }) => media2);
    const known = new Map(shows.map((media2) => [media2.id, media2]));
    const episodes = /* @__PURE__ */ new Map();
    for (const { episode, airingAt, media: media2 } of await weekOf(ctx, "mine")) episodes.set(`${media2.id}/${episode}`, { episode, airingAt, media: known.get(media2.id) ?? media2 });
    for (const media2 of shows) if (media2.nextAiringEpisode) episodes.set(`${media2.id}/${media2.nextAiringEpisode.episode}`, { ...media2.nextAiringEpisode, media: media2 });
    const ahead = [...episodes.values()].filter(({ airingAt }) => (airingAt + 3600) * second2 > ctx.now()).sort((a, b) => a.airingAt - b.airingAt);
    const first = ahead[0];
    if (!first) return { count: 0, title: "", note: "", short: "", at: iso(ctx.now() / second2), still: null };
    return {
      count: ahead.length,
      title: titleOf(first.media.title, who),
      note: dots(`Ep ${first.episode}`, first.episode === first.media.episodes && "Final"),
      short: `Ep ${first.episode}`,
      at: iso(first.airingAt),
      still: pictures(first.media).still
    };
  }
  function scheduleReport(ctx, who, week2) {
    const now = today(ctx), dayOf = ({ airingAt }) => dayNumber(ctx.time.date(airingAt * second2)) - now;
    const items = week2.filter((one) => dayOf(one) >= 0 && dayOf(one) < 7);
    return {
      count: items.length,
      today: items.filter((one) => dayOf(one) === 0).length,
      items: items.slice(0, most.schedule).map((one) => ({
        id: String(one.id),
        title: titleOf(one.media.title, who),
        note: dots(`Episode ${one.episode}`, one.episode === one.media.episodes && "final"),
        at: iso(one.airingAt),
        poster: pictures(one.media).poster,
        later: dayOf(one) > 0
      }))
    };
  }
  function placeOf(ctx, { media: media2, progress: progress2 }) {
    const [unit, last] = media2.type === "ANIME" ? ["Ep", "Last ep"] : ["Ch", "Last ch"];
    const total = all(media2), released = out(media2), next2 = progress2 + 1;
    const ready = released === null ? media2.status !== "NOT_YET_RELEASED" && !(total && progress2 >= total) : progress2 < released;
    const behind = released === null || !ready ? 0 : released - progress2;
    const airs = media2.nextAiringEpisode;
    const note = ready ? dots(`${next2 === total ? last : `${unit} ${next2}`} next`, media2.status === "FINISHED" && total ? `${progress2} of ${total}` : behind > 0 && `${behind} behind`) : airs ? `Ep ${airs.episode} airs ${when(ctx, airs.airingAt)}` : media2.status === "NOT_YET_RELEASED" ? "Not out yet" : "Caught up";
    return { next: next2, ready, behind, note, airsAt: airs?.airingAt ?? Infinity, left: total ? total - progress2 : Infinity, percent: Math.min(100, Math.round(progress2 / (total || released || Infinity) * 100)), label: `${unit} ${next2}` };
  }
  async function progressReport(ctx, who, given = {}) {
    const type = given.type === "manga" ? "MANGA" : "ANIME", signedIn2 = signedIn(ctx);
    const rows2 = watching(await current(ctx, type)).map((entry2) => ({ entry: entry2, title: titleOf(entry2.media.title, who), ...placeOf(ctx, entry2) }));
    const usual = (a, b) => Number(b.ready) - Number(a.ready) || (a.ready ? b.entry.updatedAt - a.entry.updatedAt : a.airsAt === b.airsAt ? b.entry.updatedAt - a.entry.updatedAt : a.airsAt - b.airsAt);
    const sorts = {
      behind: (a, b) => b.behind - a.behind || usual(a, b),
      left: (a, b) => Number(b.ready) - Number(a.ready) || (a.left === b.left ? usual(a, b) : a.left - b.left),
      title: (a, b) => a.title.toLowerCase() < b.title.toLowerCase() ? -1 : 1
    };
    const shown = rows2.filter(({ ready }) => ready || !given.hide).sort(sorts[String(given.sort)] ?? usual);
    return {
      count: shown.length,
      behind: rows2.reduce((sum, { behind }) => sum + behind, 0),
      items: shown.slice(0, most.progress).map(({ entry: entry2, title, next: next2, ready, note, percent, label }) => ({
        id: String(entry2.media.id),
        title,
        note: ctx.now() - (problems.get(entry2.media.id) ?? -Infinity) < minute2 ? "AniList didn\u2019t save that" : note,
        next: label,
        mark: `${entry2.media.id}:${next2}`,
        ready: ready && signedIn2,
        percent,
        poster: pictures(entry2.media).poster
      }))
    };
  }
  var scatter = (id2, seed) => Math.imul(id2 ^ seed * 2654435761, 2246822507) >>> 0;
  async function pickReport(ctx, who, given = {}) {
    const type = given.type === "manga" ? "MANGA" : "ANIME", signedIn2 = signedIn(ctx), seed = today(ctx);
    const planned = (await current(ctx, type)).filter(({ status, media: media3 }) => status === "PLANNING" && media3.status !== "NOT_YET_RELEASED" && (given.kind !== "movie" || media3.format === "MOVIE") && (given.kind !== "series" || media3.format !== "MOVIE")).sort((a, b) => scatter(a.media.id, seed) - scatter(b.media.id, seed));
    const media2 = planned[turn % (planned.length || 1)]?.media;
    if (!media2) return { count: 0, title: "", detail: "", about: "", score: "", still: null, poster: null, items: [] };
    const total = all(media2);
    const about2 = await about(ctx, media2.id).catch(() => "");
    const title = titleOf(media2.title, who), detail = dots(formatOf(media2), total && total > 1 && plural(total, type === "ANIME" ? "episode" : "chapter"), media2.genres[0]), { still, poster } = pictures(media2);
    return {
      count: planned.length,
      title,
      detail,
      about: short(about2, 320),
      score: media2.averageScore ? `${media2.averageScore}%` : "",
      still,
      poster,
      items: [{ id: String(media2.id), ready: signedIn2 }]
    };
  }
  var inRows = (covers) => Array.from({ length: Math.ceil(Math.min(covers.length, most.covers) / columns.length) }, (_, row) => ({
    id: String(row),
    ...Object.fromEntries(columns.map((key, column) => [key, covers[row * columns.length + column] ?? null]))
  }));
  async function shelfReport(ctx, who, given = {}) {
    const shelf2 = String(given.shelf) in shelves ? given.shelf : "trending";
    const found = await onShelf(ctx, shelf2);
    const covers = found.map((media2) => ({ id: String(media2.id), title: titleOf(media2.title, who), poster: pictures(media2).poster, line: media2.averageScore ? `${media2.averageScore}%` : formatOf(media2) }));
    const first = found[0];
    return { label: shelves[shelf2], count: covers.length, title: covers[0]?.title ?? "", detail: shelves[shelf2], still: first ? pictures(first).still : null, items: covers.slice(0, columns.length), rows: inRows(covers) };
  }
  function countdown(ctx, { year, month, day: day3 }) {
    if (!year) return;
    const now = fuzzy(ctx), order = dated({ year, month: month ?? 13, day: day3 ?? 32 });
    const of = (amount, unit, on) => ({ amount: String(amount), unit: amount === 1 ? unit : `${unit}s`, on, order });
    if (month && day3) {
      const days = dayNumber(`${year}-${String(month).padStart(2, "0")}-${String(day3).padStart(2, "0")}`) - today(ctx);
      return days < 0 ? void 0 : of(days, "day", `${day3} ${months[month - 1]}`);
    }
    if (month) {
      const ahead = (year - now.year) * 12 + month - now.month;
      return ahead < 0 ? void 0 : of(ahead, "month", months[month - 1] + (ahead > 11 ? ` ${year}` : ""));
    }
    return year < now.year ? void 0 : { amount: String(year), unit: "", on: "", order };
  }
  async function soonReport(ctx, who) {
    const [anime, manga, seen] = [await current(ctx, "ANIME"), await current(ctx, "MANGA"), await finished(ctx, "ANIME", 2)];
    const planned = [...anime, ...manga].filter(({ status, media: media2 }) => status === "PLANNING" && media2.status === "NOT_YET_RELEASED").map(({ media: media2 }) => media2);
    const listed = new Set([...anime, ...seen].map(({ media: media2 }) => media2.id));
    const watched = [...watching(anime), ...seen.filter(({ status }) => status === "COMPLETED")];
    const sequels = [...new Set(watched.flatMap(({ media: media2 }) => media2.relations?.edges ?? []).filter(({ relationType, node }) => relationType === "SEQUEL" && node.type === "ANIME" && node.status === "NOT_YET_RELEASED" && !listed.has(node.id)).map(({ node }) => node.id))].sort((a, b) => a - b).slice(0, 50);
    const items = [...planned.map((media2) => ({ media: media2, sequel: false })), ...(await byId(ctx, sequels)).map((media2) => ({ media: media2, sequel: true }))].flatMap(({ media: media2, sequel }) => {
      const left = countdown(ctx, media2.startDate);
      return left ? [{ media: media2, sequel, left }] : [];
    }).sort((a, b) => a.left.order - b.left.order);
    return {
      count: items.length,
      items: items.slice(0, most.soon).map(({ media: media2, sequel, left }) => ({ title: titleOf(media2.title, who), detail: dots(sequel ? "Sequel" : formatOf(media2), left.on), amount: left.amount, unit: left.unit, poster: pictures(media2).poster }))
    };
  }
  async function statsReport(ctx, { statistics: { anime, manga }, mediaListOptions }) {
    const counts = /* @__PURE__ */ new Map();
    for (const { media: media2, status } of [...await finished(ctx, "ANIME", 2), ...watching(await current(ctx, "ANIME"))]) if (status !== "DROPPED") for (const genre of media2.genres) counts.set(genre, (counts.get(genre) ?? 0) + 1);
    const genres = [...counts].sort((a, b) => b[1] - a[1]).slice(0, most.genres);
    const tenth = (value) => Math.round(value * 10) / 10;
    return {
      days: tenth(anime.minutesWatched / 1440),
      titles: anime.count,
      episodes: anime.episodesWatched,
      score: mediaListOptions?.scoreFormat === "POINT_100" ? tenth(anime.meanScore) : tenth(anime.meanScore / 10),
      chapters: manga.chaptersRead,
      volumes: manga.volumesRead,
      series: manga.count,
      genres: genres.map(([name2, count]) => ({ name: name2, count, share: Math.round(count / genres[0][1] * 100) }))
    };
  }
  function activityReport(ctx, { stats: stats2 }) {
    const amounts = new Map((stats2?.activityHistory ?? []).map(({ date: date2, amount }) => [Math.floor(date2 * second2 / day2), amount]));
    const now = today(ctx);
    const monday = now - (now + 3) % 7, first = monday - (most.weeks - 1) * 7;
    const seen = [...amounts].filter(([date2]) => date2 >= first).map(([, amount]) => amount).sort((a, b) => a - b);
    const level = (amount) => amount <= 0 ? 0 : 1 + [0.25, 0.5, 0.75].filter((part) => amount > seen[Math.floor((seen.length - 1) * part)]).length;
    let streak = 0;
    for (let date2 = amounts.get(now) ? now : now - 1; amounts.get(date2); date2--) streak++;
    return {
      streak,
      week: Array.from({ length: now - monday + 1 }, (_, index) => amounts.get(monday + index) ?? 0).reduce((sum, amount) => sum + amount, 0),
      weeks: Array.from({ length: most.weeks }, (_, week2) => Object.fromEntries(Array.from({ length: most.days }, (_2, weekday) => {
        const date2 = first + week2 * 7 + weekday;
        return [`d${weekday}`, date2 > now ? -1 : level(amounts.get(date2) ?? 0)];
      })))
    };
  }
  function deed(status, progress2) {
    if (status === "completed") return "finished";
    const several = progress2?.includes(" - ") ? "s" : "";
    return short(progress2 ? `${status.replace(/episode$/, `ep${several}`).replace(/chapter$/, `ch${several}`)} ${progress2.replace(" - ", "\u2013")}` : status, 48);
  }
  async function friendsReport(ctx, who) {
    const items = (await following(ctx)).map(({ id: id2, status, progress: progress2, createdAt, user, media: media2 }) => ({
      id: String(id2),
      person: user.name.slice(0, 32),
      did: deed(status, progress2),
      title: titleOf(media2.title, who),
      at: iso(createdAt),
      face: picture2(user.avatar.medium),
      ...pictures(media2)
    }));
    const first = items[0];
    return {
      count: items.length,
      person: first?.person ?? "",
      title: first?.title ?? "",
      did: first?.did ?? "",
      face: first?.face ?? null,
      still: first?.still ?? null,
      items: items.slice(0, most.friends).map(({ still, ...item }) => item)
    };
  }
  async function updatesReport(ctx, who) {
    const { unread, items } = await notifications(ctx);
    const words2 = {
      FollowingNotification: ["follow", "Followed you"],
      ActivityLikeNotification: ["like", "Liked your activity"],
      ActivityReplyLikeNotification: ["like", "Liked your reply"],
      ThreadLikeNotification: ["like", "Liked your thread"],
      ThreadCommentLikeNotification: ["like", "Liked your comment"],
      ActivityMentionNotification: ["reply", "Mentioned you"],
      ThreadCommentMentionNotification: ["reply", "Mentioned you"],
      ActivityMessageNotification: ["reply", "Sent you a message"]
    };
    const read = items.slice(0, most.updates).map(({ __typename, id: id2, createdAt, episode, media: media2, user }) => {
      const [kind, note] = __typename === "AiringNotification" ? ["aired", `Episode ${episode} aired`] : __typename === "RelatedMediaAdditionNotification" ? ["added", "New on AniList"] : words2[__typename] ?? ["reply", "Replied to you"];
      return { id: String(id2), title: media2 ? titleOf(media2.title, who) : user?.name ?? "AniList", note, kind, at: iso(createdAt), poster: media2 ? pictures(media2).poster : null };
    });
    return { unread, count: read.length, items: read };
  }
  async function birthdaysReport(ctx, who) {
    const items = (await birthdays(ctx)).slice(0, most.birthdays).map(({ id: id2, name: name2, image, media: media2 }) => ({
      id: String(id2),
      name: short(name2.userPreferred, 80),
      short: short(name2.first?.trim() || name2.userPreferred, 32),
      from: titleOf(media2.nodes[0].title, who),
      face: picture2(image.large)
    }));
    return { count: items.length, name: items[0]?.name ?? "", from: items[0]?.from ?? "", face: items[0]?.face ?? null, items };
  }
  function scoreOf({ score, media: media2 }, who) {
    if (!score) return media2.averageScore ? `${media2.averageScore}%` : "";
    switch (who.mediaListOptions?.scoreFormat) {
      case "POINT_5":
        return `${score}/5`;
      case "POINT_3":
        return ["", "Bad", "Okay", "Good"][score] ?? "";
      default:
        return String(score);
    }
  }
  var chosen = (value) => Array.isArray(value) ? value : [];
  var states = { RELEASING: "Airing", NOT_YET_RELEASED: "Not out yet", HIATUS: "On hiatus", CANCELLED: "Cancelled" };
  async function titlesReport(ctx, who, given = {}) {
    const type = given.type === "manga" ? "MANGA" : "ANIME";
    const names = String(given.custom ?? "").split(",").map((name2) => name2.trim().toLowerCase()).filter(Boolean);
    const statuses = new Set(given.lists === void 0 ? ["CURRENT"] : chosen(given.lists).map((value) => value.toUpperCase()));
    const late = names.length > 0 || statuses.has("COMPLETED") || statuses.has("DROPPED");
    const entries = [...await current(ctx, type), ...late ? await finished(ctx, type) : []];
    const allowed = (picked, options) => picked.length && picked.length < options.length ? new Set(picked.map((value) => value.toUpperCase())) : void 0;
    const format = allowed(chosen(given.formats), formats), state = allowed(chosen(given.airing), airingStates);
    const genre = chosen(given.genres);
    const found = entries.filter(({ status, custom, media: media2 }) => (statuses.has(status) || custom.some((name2) => names.includes(name2.toLowerCase()))) && (!format || format.has(media2.format ?? "")) && (!state || state.has(media2.status)) && (!genre.length || media2.genres.some((one) => genre.includes(one)))).map((entry2) => ({ entry: entry2, title: titleOf(entry2.media.title, who) }));
    const highest = (of) => (a, b) => of(b) - of(a);
    const sorts = {
      title: (a, b) => {
        const [x, y] = [a.title.toLowerCase(), b.title.toLowerCase()];
        return x < y ? -1 : x > y ? 1 : 0;
      },
      updated: highest(({ entry: entry2 }) => entry2.updatedAt),
      added: highest(({ entry: entry2 }) => entry2.createdAt),
      started: highest(({ entry: entry2 }) => dated(entry2.startedAt)),
      finished: highest(({ entry: entry2 }) => dated(entry2.completedAt)),
      score: highest(({ entry: entry2 }) => entry2.score * 1e3 + (entry2.media.averageScore ?? 0)),
      progress: highest(({ entry: entry2 }) => entry2.progress),
      popularity: highest(({ entry: entry2 }) => entry2.media.popularity),
      airing: (a, b) => {
        const [x, y] = [a, b].map(({ entry: entry2 }) => entry2.media.nextAiringEpisode?.airingAt ?? 1e12);
        return x - y;
      }
    };
    found.sort(sorts[String(given.sort)] ?? sorts.updated);
    if (given.reverse) found.reverse();
    const own = names.length ? entries.flatMap(({ custom }) => custom).find((name2) => names.includes(name2.toLowerCase())) : void 0;
    const label = statuses.size + names.length !== 1 ? "My list" : own ?? (names.length ? String(given.custom).trim() : type === "MANGA" && statuses.has("CURRENT") ? "Reading" : type === "MANGA" && statuses.has("REPEATING") ? "Rereading" : listStatuses.find(({ value }) => statuses.has(value.toUpperCase()))?.label ?? "My list");
    const items = found.slice(0, most.list).map(({ entry: entry2, title }) => {
      const { media: media2, progress: progress2 } = entry2, total = all(media2);
      return {
        id: String(media2.id),
        title,
        detail: short(dots(formatOf(media2), media2.genres[0], media2.type === "MANGA" && media2.status === "RELEASING" ? "Ongoing" : states[media2.status]), 64),
        progress: total === 1 ? formatOf(media2) : total && progress2 >= total ? plural(total, type === "ANIME" ? "ep" : "ch") : `${progress2}/${total ?? "?"}`,
        score: scoreOf(entry2, who),
        poster: pictures(media2).poster
      };
    });
    return { count: found.length, label: short(label, 64), items, rows: inRows(items.map(({ id: id2, title, poster, progress: progress2 }) => ({ id: id2, title, poster, line: progress2 }))) };
  }
  var eventOf = (who) => ({ episode, airingAt, media: media2 }) => ({
    title: `${titleOf(media2.title, who)} \xB7 Ep ${episode}`,
    start: iso(airingAt),
    end: iso(airingAt + (media2.duration ?? 24) * 60),
    allDay: false
  });
  var name = (key) => capabilities_exports[key].name;
  var sensors = [
    { key: "behind", of: "me", label: "Episodes behind", icon: "playlist_play" },
    { key: "today", of: "me", label: "Episodes airing today", icon: "live_tv" },
    { key: "days", of: "profile", label: "Days watched", icon: "schedule", unit: "d", digits: 1 },
    { key: "episodes", of: "profile", label: "Episodes watched", icon: "tv" },
    { key: "unread", of: "social", label: "Unread updates", icon: "notifications" }
  ];
  var load = async (ctx, key) => {
    const who = await person(ctx);
    const [of, sensor] = key.split("/");
    const report2 = (capability, value) => ({ key, capability, value });
    switch (sensor) {
      case void 0:
        break;
      case "behind":
        return [report2("sensor.number.v1", { value: (await progressReport(ctx, who)).behind, digits: 0 })];
      case "today":
        return [report2("sensor.number.v1", { value: scheduleReport(ctx, who, await weekOf(ctx, "mine")).today, digits: 0 })];
      case "days":
        return [report2("sensor.number.v1", { value: Math.round(who.statistics.anime.minutesWatched / 144) / 10, unit: "d", digits: 1 })];
      case "episodes":
        return [report2("sensor.number.v1", { value: who.statistics.anime.episodesWatched, digits: 0 })];
      case "unread":
        return [report2("sensor.number.v1", { value: (await notifications(ctx)).unread, digits: 0 })];
    }
    const calendar2 = (week2) => report2("calendar.events.v1", { events: week2.slice(0, 40).map(eventOf(who)) });
    switch (of) {
      case "me": {
        const week2 = await weekOf(ctx, "mine");
        return [
          report2(name("next"), await nextReport(ctx, who)),
          report2(name("schedule"), scheduleReport(ctx, who, week2)),
          calendar2(week2),
          report2(name("progress"), await progressReport(ctx, who)),
          report2(name("pick"), await pickReport(ctx, who)),
          report2(name("titles"), await titlesReport(ctx, who))
        ];
      }
      case "popular": {
        const week2 = await weekOf(ctx, "popular");
        return [report2(name("schedule"), scheduleReport(ctx, who, week2)), calendar2(week2)];
      }
      case "soon":
        return [report2(name("soon"), await soonReport(ctx, who))];
      case "profile":
        return [report2(name("stats"), await statsReport(ctx, who)), report2(name("activity"), activityReport(ctx, who))];
      case "discover":
        return [report2(name("shelf"), await shelfReport(ctx, who))];
      case "birthdays":
        return [report2(name("birthdays"), await birthdaysReport(ctx, who))];
      case "social":
        return [report2(name("friends"), await friendsReport(ctx, who)), report2(name("updates"), await updatesReport(ctx, who))];
      default:
        return [];
    }
  };
  var albums = [{ kind: "watching", label: "Watching" }, { kind: "planning", label: "Planning" }, { kind: "favourites", label: "Favourites" }];
  async function album(ctx, kind) {
    const found = kind === "favourites" ? await onShelf(ctx, "favourites") : (await current(ctx, "ANIME")).filter(({ status }) => kind === "planning" ? status === "PLANNING" : status === "CURRENT" || status === "REPEATING").map(({ media: media2 }) => media2);
    return found.filter(({ bannerImage }) => bannerImage);
  }
  var { catalog, refresh, report, invoke, calendar, browse, resolve } = defineRuntimeModule({
    async catalog(ctx) {
      const label = await person(ctx).then(({ name: name2 }) => name2, (error) => {
        if (error instanceof Busy) return ctx.settings.username.trim().replace(/^@/, "");
        throw error;
      });
      const parts = (of) => sensors.filter((sensor) => sensor.of === of).map(({ key, label: label2, icon }, order) => ({ key: `${of}/${key}`, label: label2, icon, order, partOf: of, capabilities: ["sensor.number.v1"] }));
      return [
        { key: "me", label, icon: "person", order: 0, default: true, capabilities: [...["next", "schedule", "progress", "pick", "titles"].map(name), "calendar.events.v1"] },
        ...parts("me"),
        { key: "soon", label, icon: "upcoming", order: 1, capabilities: [name("soon")] },
        { key: "profile", label, icon: "bar_chart", order: 2, capabilities: [name("stats"), name("activity")] },
        ...parts("profile"),
        ...signedIn(ctx) ? [{ key: "social", label, icon: "group", order: 3, capabilities: [name("friends"), name("updates")] }, ...parts("social")] : [],
        { key: "popular", label: "Popular shows", icon: "trending_up", order: 4, capabilities: [name("schedule"), "calendar.events.v1"] },
        { key: "discover", label: "AniList", icon: "explore", order: 5, capabilities: [name("shelf")] },
        { key: "birthdays", label: "AniList", icon: "cake", order: 6, capabilities: [name("birthdays")] }
      ];
    },
    async refresh(ctx, all2) {
      const first = !started && all2.length > 1 ? all2.filter((key) => key.split("/")[0] === "me") : [];
      started = true;
      const keys = first.length ? first : all2;
      if (keys.length < all2.length) await ctx.resources.reload();
      const found = [];
      let failure;
      for (const key of keys) await load(ctx, key).then((reports) => {
        found.push(...reports);
      }, (error) => {
        if (isRefusal(error)) throw error;
        failure = error;
        ctx.log("warn", `${key}: ${error instanceof Error ? error.message : "no answer"}`);
      });
      if (failure && !found.length) throw failure;
      return found;
    },
    async report(ctx, { capability, settings }) {
      const who = await person(ctx);
      switch (capability) {
        case name("progress"):
          return progressReport(ctx, who, settings);
        case name("pick"):
          return pickReport(ctx, who, settings);
        case name("shelf"):
          return shelfReport(ctx, who, settings);
        case name("titles"):
          return titlesReport(ctx, who, settings);
        default:
          return null;
      }
    },
    async invoke(ctx, { capability, action, args }) {
      const finish = async () => {
        await ctx.resources.reload();
        return "accepted";
      };
      if (capability === name("pick") && action === "again") {
        turn++;
        return finish();
      }
      if (!signedIn(ctx)) return "declined";
      const entryOf = async (id2) => {
        for (const type of ["ANIME", "MANGA"]) {
          const entry2 = (await current(ctx, type)).find(({ media: media2 }) => media2.id === id2);
          if (entry2) return entry2;
        }
      };
      const change = async (entry2, to) => {
        try {
          await save(ctx, entry2, to);
          problems.delete(entry2.media.id);
        } catch (error) {
          if (isRefusal(error)) throw error;
          ctx.log("warn", `AniList didn\u2019t save it. ${error instanceof Error ? error.message : ""}`);
          problems.set(entry2.media.id, ctx.now());
          await ctx.resources.reload();
          return "declined";
        }
        return finish();
      };
      if (capability === name("pick") && action === "start") {
        const entry2 = await entryOf(Number(args.id));
        if (!entry2 || entry2.status !== "PLANNING") return "declined";
        return change(entry2, { status: "CURRENT", startedAt: fuzzy(ctx) });
      }
      if (capability === name("progress") && action === "watched") {
        const [id2, next2] = String(args.mark).split(":").map(Number);
        const entry2 = await entryOf(id2);
        if (!entry2 || !next2) return "declined";
        if (entry2.progress >= next2) return finish();
        if (entry2.progress !== next2 - 1) return "declined";
        const last = next2 === all(entry2.media), again = entry2.status === "REPEATING";
        return change(entry2, {
          progress: next2,
          ...entry2.progress === 0 && !entry2.startedAt.year && !again ? { startedAt: fuzzy(ctx) } : {},
          ...last ? { status: "COMPLETED", ...again ? { repeat: entry2.repeat + 1 } : { completedAt: fuzzy(ctx) } } : {}
        });
      }
      return "declined";
    },
    async calendar(ctx, { key, start, end, zone, maxItems }) {
      const who = await person(ctx);
      const shows = key === "popular" ? await popular(ctx) : watching(await current(ctx, "ANIME")).map(({ media: media2 }) => media2.id);
      const found = await airing(ctx, shows, Date.parse(ctx.time.midnight(start, zone)), Date.parse(ctx.time.midnight(end, zone)));
      return { events: found.slice(0, maxItems).map(eventOf(who)) };
    },
    async browse(ctx, { path }) {
      if (path === null) return { collections: await Promise.all(albums.map(async ({ kind, label }) => {
        const found = await album(ctx, kind);
        return { kind, label, count: found.length, path: kind, ...found[0] ? { thumbnail: found[0].bannerImage } : {} };
      })) };
      const who = await person(ctx);
      return { photos: (await album(ctx, path)).map(({ id: id2, bannerImage, title }) => ({ id: String(id2), image: bannerImage, label: titleOf(title, who) })) };
    },
    async resolve(ctx, { picks }) {
      const photos = /* @__PURE__ */ new Map();
      for (const { kind } of picks) for (const { id: id2, bannerImage } of await album(ctx, kind)) photos.set(String(id2), { id: String(id2), width: 1900, height: 400, image: bannerImage });
      return { photos: [...photos.values()] };
    }
  });
  return __toCommonJS(module_exports);
})();
