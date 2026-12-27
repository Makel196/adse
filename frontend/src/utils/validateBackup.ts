import { MAX_MANUAL_STEPS, MAX_STEP_TOTAL, RACE_DAY, validRaceWindow } from "./gameScores";
import type { CoupleAppState } from "@shared/types";

const MAX_BACKUP_BYTES = 2 * 1024 * 1024;
const MAX_DEPTH = 16;
type Check = (value: unknown, path: string) => void;
type Fields = Record<string, Check>;

function invalid(path: string, explanation: string): never {
  throw new Error(`Geçersiz yedek: ${path} ${explanation}.`);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const text: Check = (value, path) => {
  if (typeof value !== "string") invalid(path, "metin olmalı");
};
const nonemptyText: Check = (value, path) => {
  text(value, path);
  if (!(value as string).trim()) invalid(path, "boş olamaz");
};
const boolean: Check = (value, path) => {
  if (typeof value !== "boolean") invalid(path, "doğru/yanlış değeri olmalı");
};

function number(
  minimum: number,
  integer = false,
  maximum = Number.MAX_SAFE_INTEGER,
): Check {
  return (value, path) => {
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < minimum ||
      value > maximum ||
      (integer && !Number.isSafeInteger(value))
    ) {
      invalid(path, `geçerli ${integer ? "bir tam sayı" : "bir sayı"} olmalı`);
    }
  };
}

function oneOf(values: readonly string[]): Check {
  return (value, path) => {
    if (typeof value !== "string" || !values.includes(value))
      invalid(path, "tanınan bir seçenek olmalı");
  };
}

function optional(check: Check): Check {
  return (value, path) => {
    if (value !== undefined) check(value, path);
  };
}

function object(fields: Fields): Check {
  return (value, path) => {
    if (!isObject(value)) invalid(path, "bir kayıt olmalı");
    for (const [key, check] of Object.entries(fields))
      check(value[key], `${path}.${key}`);
  };
}

function array(check: Check, uniqueIds = false): Check {
  return (value, path) => {
    if (!Array.isArray(value)) invalid(path, "bir liste olmalı");
    const ids = new Set<string>();
    value.forEach((item, index) => {
      check(item, `${path}[${index}]`);
      if (uniqueIds && isObject(item)) {
        const id = item.id as string;
        if (ids.has(id))
          invalid(`${path}[${index}].id`, "listede tekrar edemez");
        ids.add(id);
      }
    });
  };
}

function map(check: Check, validKey: (key: string) => boolean): Check {
  return (value, path) => {
    if (!isObject(value)) invalid(path, "bir kayıt olmalı");
    for (const [key, item] of Object.entries(value)) {
      if (!validKey(key))
        invalid(`${path}.${key}`, "geçerli bir anahtar olmalı");
      check(item, `${path}.${key}`);
    }
  };
}

const timestamp = number(0, true);
const positive = number(Number.MIN_VALUE);
const score = number(0, true);
const partner = oneOf(["adil", "sevgi"]);
const isPartner = (key: string) => key === "adil" || key === "sevgi";
const currency = optional(oneOf(["TRY", "USD", "EUR", "XAU"]));
const ratings = map(number(0, false, 5), isPartner);
const month: Check = (value, path) => {
  if (typeof value !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    invalid(path, "YYYY-AA biçiminde bir ay olmalı");
  }
};
const date: Check = (value, path) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    invalid(path, "YYYY-AA-GG biçiminde bir tarih olmalı");
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value
  ) {
    invalid(path, "gerçek bir takvim tarihi olmalı");
  }
};
const entity: Fields = {
  id: nonemptyText,
  updatedAt: timestamp,
  deleted: optional(boolean),
};
const partnerStatus = object({
  mood: oneOf(["mutlu", "ozledim", "romantik", "enerjik", "sakin", "yorgun"]),
  message: text,
  updatedAt: timestamp,
});
const profileName: Check = (value, path) => {
  text(value, path);
  const name = value as string;
  if (name !== name.trim() || Array.from(name).length > 40 || /[\p{Cc}\u2028\u2029]/u.test(name)) {
    invalid(path, "tek satır, kırpılmış ve en fazla 40 karakter olmalı");
  }
};
const partnerProfile: Check = (value, path) => {
  object({ name: profileName, updatedAt: timestamp })(value, path);
  if (isObject(value) && Object.keys(value).some((key) => key !== "name" && key !== "updatedAt")) {
    invalid(path, "yalnız isim ve güncelleme zamanı içermeli");
  }
};
const partnerProfiles: Check = (value, path) => {
  map(partnerProfile, isPartner)(value, path);
  object({ adil: partnerProfile, sevgi: partnerProfile })(value, path);
};

const validateStepRace: Check = (value, path) => {
  object({
    startedAt: timestamp, endsAt: timestamp, closedAt: optional(timestamp),
    entries: map(object({ total: optional(number(0, true, MAX_STEP_TOTAL)), manual: optional(number(1, true, MAX_MANUAL_STEPS)), measuredAt: timestamp }), isPartner),
  })(value, path);
  const race = value as import("@shared/types").StepRace;
  const { startedAt, endsAt, closedAt, entries } = race;
  if (!validRaceWindow(race) || (closedAt !== undefined && closedAt < startedAt)) invalid(path, "yarış süresi geçersiz");
  for (const entry of Object.values(entries)) {
    if (entry && (entry.measuredAt < startedAt || entry.measuredAt > 8.64e15 ||
      ((entry.total !== undefined || entry.manual !== undefined) && entry.measuredAt > endsAt + RACE_DAY))) invalid(path, "ölçüm zamanı geçersiz");
  }
};

const schema: Fields = {
  version: number(1, true),
  personalDatesVersion: number(0, true),
  partnerProfiles,
  relationshipStartDate: (value, path) => {
    if (value !== "") date(value, path);
  },
  partnerStatuses: map(partnerStatus, isPartner),
  movies: array(
    object({
      ...entity,
      title: nonemptyText,
      mediaType: oneOf(["film", "dizi", "anime", "belgesel"]),
      genre: text,
      status: oneOf(["watchlist", "watching", "watched"]),
      addedBy: partner,
      note: text,
      ratings,
      watchedAt: optional(date),
    }),
    true,
  ),
  savingEntries: array(
    object({
      ...entity,
      amount: positive,
      currency,
      monthKey: month,
      addedBy: partner,
      note: text,
      goalId: optional(nonemptyText),
      createdAt: date,
    }),
    true,
  ),
  savingGoals: array(
    object({
      ...entity,
      title: nonemptyText,
      targetAmount: positive,
      currency,
      icon: nonemptyText,
      accent: nonemptyText,
    }),
    true,
  ),
  monthlyTargets: (value, path) => {
    map(
      object({ monthKey: month, amount: number(0), updatedAt: timestamp,
        others: optional(map(number(0), (key) => ["USD", "EUR", "XAU"].includes(key))) }),
      (key) => /^\d{4}-(0[1-9]|1[0-2])$/.test(key),
    )(value, path);
    for (const [key, target] of Object.entries(
      value as Record<string, { monthKey: string }>,
    )) {
      if (target.monthKey !== key)
        invalid(`${path}.${key}.monthKey`, "kayıt anahtarıyla aynı ay olmalı");
    }
  },
  scoreSeasons: array(object({
    id: nonemptyText, scores: object({ adil: score, sevgi: score }), updatedAt: number(1, true, 8.64e15), resetBy: partner,
  }), true),
  challenges: array(
    object({
      ...entity,
      title: nonemptyText,
      description: text,
      icon: nonemptyText,
      scores: object({ adil: score, sevgi: score }),
      targetScore: number(1, true),
      scoreResetAt: optional(timestamp),
      scoreChangedAt: optional(map(timestamp, isPartner)),
      stepRace: optional(validateStepRace),
      createdBy: partner,
    }),
    true,
  ),
  reflexRecords: (value, path) => {
    map(object({ partner, bestMs: positive, updatedAt: timestamp }), isPartner)(
      value,
      path,
    );
    for (const [key, record] of Object.entries(
      value as Record<string, { partner: string }>,
    )) {
      if (record.partner !== key)
        invalid(`${path}.${key}.partner`, "kayıt sahibine ait olmalı");
    }
  },
  quizRounds: array((value, path) => {
    object({
      id: nonemptyText,
      question: nonemptyText,
      author: partner,
      secretAnswer: text,
      options: array(text),
      guessedAnswer: optional(text),
      guessedBy: optional(partner),
      isCorrect: optional(boolean),
      updatedAt: timestamp,
    })(value, path);
    const round = value as {
      options: string[];
      secretAnswer: string;
      guessedAnswer?: string;
    };
    if (
      round.options.length < 2 ||
      !round.options.includes(round.secretAnswer) ||
      (round.guessedAnswer !== undefined &&
        !round.options.includes(round.guessedAnswer))
    ) {
      invalid(
        path,
        "en az iki seçenek ve bu seçeneklere ait cevaplar içermeli",
      );
    }
  }, true),
  bonusPoints: map(score, isPartner),
  places: array(
    object({
      ...entity,
      name: nonemptyText,
      city: text,
      category: oneOf(["doga", "kafe", "muze", "tatil", "manzara"]),
      visited: boolean,
      addedBy: partner,
      note: text,
    }),
    true,
  ),
  foods: array(
    object({
      ...entity,
      name: nonemptyText,
      placeName: text,
      category: oneOf(["aksam", "tatli", "kahve", "sokak", "evde"]),
      tried: boolean,
      addedBy: partner,
      ratings,
      note: text,
    }),
    true,
  ),
  activities: array(
    object({
      ...entity,
      title: nonemptyText,
      description: text,
      category: oneOf(["evde", "disarida", "romantik", "yaratici"]),
      completed: boolean,
      completedAt: optional(date),
      addedBy: oneOf(["adil", "sevgi", "sistem"]),
    }),
    true,
  ),
  specialDates: array(
    object({
      ...entity,
      title: nonemptyText,
      date,
      repeatYearly: boolean,
      icon: nonemptyText,
      omitYear: optional(boolean),
    }),
    true,
  ),
  loveNotes: array(
    object({ ...entity, author: partner, text: nonemptyText, createdAt: date, writtenAt: optional(timestamp),
      reactions: optional(map(object({
        id: optional(oneOf(["love", "adore", "touched", "hug", "laugh", "applause"])), at: timestamp,
      }), isPartner)) }),
    true,
  ),
  lastModifiedAt: timestamp,
};

function checkStructure(value: unknown, depth = 0): void {
  if (depth > MAX_DEPTH) invalid("veri", "çok fazla iç içe kayıt içeriyor");
  if (typeof value === "number" && !Number.isFinite(value))
    invalid("veri", "sonlu sayılar içermeli");
  if (Array.isArray(value)) {
    for (const child of value) checkStructure(child, depth + 1);
  } else if (isObject(value)) {
    for (const [key, child] of Object.entries(value)) {
      if (["__proto__", "constructor", "prototype"].includes(key))
        invalid("veri", "desteklenmeyen bir alan içeriyor");
      checkStructure(child, depth + 1);
    }
  }
}

/** Validates every supplied record before a backup can be merged or persisted.
 * Missing legacy collections receive neutral values, never sample content.
 */
export function parseAppStateBackup(jsonText: string): CoupleAppState {
  if (
    jsonText.length > MAX_BACKUP_BYTES ||
    new TextEncoder().encode(jsonText).byteLength > MAX_BACKUP_BYTES
  ) {
    throw new Error("Yedek en fazla 2 MiB olabilir.");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error("Yedek JSON biçiminde okunamadı.");
  }
  checkStructure(parsed);
  if (!isObject(parsed)) invalid("veri", "bir uygulama kaydı olmalı");
  const keys = Object.keys(parsed);
  if (
    !keys.some(
      (key) =>
        Object.hasOwn(schema, key) &&
        key !== "version" &&
        key !== "personalDatesVersion" &&
        key !== "lastModifiedAt",
    )
  ) {
    invalid("veri", "uygulamaya ait kayıtlar içermeli");
  }
  for (const key of keys) {
    if (!Object.hasOwn(schema, key))
      invalid(key, "tanınan bir uygulama alanı olmalı");
    schema[key](parsed[key], key);
  }

  const defaults: CoupleAppState = {
    version: 1,
    relationshipStartDate: "",
    partnerStatuses: {
      adil: { mood: "sakin", message: "", updatedAt: 0 },
      sevgi: { mood: "sakin", message: "", updatedAt: 0 },
    },
    movies: [],
    savingEntries: [],
    savingGoals: [],
    monthlyTargets: {},
    challenges: [],
    reflexRecords: {},
    quizRounds: [],
    bonusPoints: { adil: 0, sevgi: 0 },
    places: [],
    foods: [],
    activities: [],
    specialDates: [],
    loveNotes: [],
    lastModifiedAt: 0,
  };
  const valid = parsed as Partial<CoupleAppState>;
  return {
    ...defaults,
    ...valid,
    partnerStatuses: { ...defaults.partnerStatuses, ...valid.partnerStatuses },
    bonusPoints: { ...defaults.bonusPoints, ...valid.bonusPoints },
  };
}
