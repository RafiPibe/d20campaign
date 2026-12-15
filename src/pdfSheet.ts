import {
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFString,
  PDFTextField,
  type PDFObject,
} from "pdf-lib";

// Reads a filled copy of the sheet in public/character-sheet.pdf ("DLDM 5E24 Character Sheet")
// into the flat field map Sheet.tsx stores. Field names below are that PDF's own form fields.

type Data = Record<string, string | boolean>;
type Fields = Map<string, string | boolean>;

// Every field's value, by name. This PDF's page widgets and its form list are separate
// objects, and viewers save into one or the other, so both are read and a filled value wins.
export async function readPdf(bytes: ArrayBuffer): Promise<Fields> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out: Fields = new Map();
  const put = (name: string, value: string | boolean) => {
    if (value !== "" && value !== false) out.set(name, value);
  };
  const text = (o: PDFObject | undefined) =>
    o instanceof PDFString || o instanceof PDFHexString
      ? o.decodeText().trim()
      : "";
  const on = (o: PDFObject | undefined) =>
    o instanceof PDFName && !["", "Off"].includes(o.decodeText()); // blank boxes here say "/"
  for (const page of doc.getPages()) {
    const annots = page.node.Annots();
    for (let i = 0; i < (annots?.size() ?? 0); i++) {
      const w = doc.context.lookup(annots!.get(i));
      if (!(w instanceof PDFDict)) continue;
      const parent = doc.context.lookup(w.get(PDFName.of("Parent")));
      const field =
        w.has(PDFName.of("T")) || !(parent instanceof PDFDict) ? w : parent;
      const name = text(field.get(PDFName.of("T")));
      if (!name) continue;
      const v = field.get(PDFName.of("V"));
      if (field.get(PDFName.of("FT")) === PDFName.of("Btn"))
        put(
          name,
          out.get(name) === true || on(v) || on(w.get(PDFName.of("AS"))),
        );
      else if (!out.has(name)) put(name, text(v));
    }
  }
  for (const f of doc.getForm().getFields()) {
    const name = f.getName();
    if (f instanceof PDFTextField && !out.has(name))
      put(name, f.getText()?.trim() ?? "");
    if (f instanceof PDFCheckBox && f.isChecked()) put(name, true);
  }
  return out;
}

// Spell rows: page 2's 20 rows (page 4's first 20 share their level and name fields), then
// page 4's last 10. Numbers are "Text Field<n>" for level, name, casting time, range, notes and
// page 4's notes, then "Check Box<n>" for page 4's C, R, V, S, M. Page 2's boxes are CB-SPELL<x><row>.
const SPELL_ROWS = [
  [1, 2, 3, 4, 6, 7, 4153, 5154, 1150, 2151, 3152],
  [9, 10, 12, 13, 15, 16, 10159, 6155, 8157, 9158, 7156],
  [17, 18, 20, 21, 23, 24, 15164, 11160, 13162, 14163, 12161],
  [25, 26, 28, 29, 31, 32, 119247, 146274, 16165, 17166, 18167],
  [33, 34, 36, 37, 3927, 4028, 120248, 147275, 19168, 20169, 21170],
  [4129, 4331, 4432, 4533, 4735, 4836, 121249, 148276, 22171, 23172, 24173],
  [5038, 5139, 5341, 5442, 5644, 5745, 122250, 149277, 25174, 26175, 27176],
  [5846, 5947, 6149, 62, 64, 65, 123251, 150278, 28177, 29178, 30179],
  [66, 67, 69, 70, 72, 73, 124252, 151279, 31180, 32181, 33182],
  [74, 75, 76, 77, 79, 80, 125253, 152280, 34183, 35184, 36185],
  [81, 8351, 8452, 8553, 8755, 8856, 126254, 153281, 37186, 38187, 39188],
  [9058, 9159, 9361, 9462, 9664, 9765, 127255, 154282, 40189, 42191, 43192],
  [9866, 9967, 10169, 10270, 10472, 10573, 128256, 155283, 44193, 45194, 46195],
  [
    10674, 10775, 10977, 11078, 11280, 11381, 129257, 156284, 47196, 48197,
    49198,
  ],
  [
    11482, 11583, 11785, 11886, 12088, 12189, 130258, 157285, 50199, 51200,
    52201,
  ],
  [
    12290, 12391, 12492, 12593, 12795, 12896, 131259, 158286, 53202, 54203,
    55204,
  ],
  [
    13098, 13199, 133101, 134102, 136104, 137105, 132260, 159287, 56205, 57206,
    58207,
  ],
  [
    138106, 139107, 141109, 142110, 144112, 145113, 133261, 160288, 59208,
    60209, 61210,
  ],
  [
    146114, 147115, 149117, 150118, 152120, 153121, 134262, 161289, 62211,
    63212, 41190,
  ],
  [
    154122, 155123, 156124, 157125, 159127, 160128, 135263, 162290, 64213,
    66215, 65214,
  ],
  [
    161129, 163131, 165133, 166134, 168136, 0, 136264, 163291, 70219, 71220,
    90221,
  ],
  [
    170138, 171139, 174142, 175143, 177145, 0, 137265, 164292, 94222, 96224,
    97225,
  ],
  [178146, 179147, 182, 183, 185, 0, 138266, 165293, 98226, 99227, 100228],
  [186, 187, 190, 191, 193, 0, 139267, 166294, 101229, 102230, 103231],
  [194, 195, 198, 199, 201, 0, 140268, 167295, 104232, 105233, 106234],
  [202, 203, 205, 206, 208, 0, 141269, 168296, 107235, 108236, 109237],
  [210, 211, 214, 215, 217, 0, 142270, 169297, 110238, 111239, 112240],
  [218, 219, 222, 223, 225, 0, 143271, 170298, 113241, 114242, 115243],
  [226, 227, 230, 231, 233, 0, 144272, 171299, 116244, 117245, 95223],
  [234, 235, 237, 238, 240, 0, 118246, 145273, 67216, 69218, 68217],
];
// Spell slots by level: the total's text field, then the expended boxes on page 2 (CB-SS<n>)
// and on page 4 (Check Box<n>).
const SLOTS: [number, number[], (number | string)[]][] = [
  [142, [1, 2, 3, 4], [740, 754, 765, 776]],
  [143, [5, 6, 7], [733, 787, 798]],
  [144, [8, 9, 10], [722, 8110, 809]],
  [145, [11, 12, 13], [8413, 8312, 8211]],
  [146, [14, 15, 16], [8716, 8615, 8514]],
  [147, [17, 18], [8918, 8817]],
  [148, [19, 20], [9119, "021"]],
  [149, [21], [9320]],
  [150, [22], [921]],
];
// Skill (as Sheet.tsx names it) and the PDF's proficiency box stem: <stem>PROF and <stem>EXP.
const SKILLS: [string, string][] = [
  ["Athletics", "ATHLETIC"],
  ["Acrobatics", "ACRO"],
  ["SleightOfHand", "SOH"],
  ["Stealth", "STEALTH"],
  ["Arcana", "ARCANA"],
  ["History", "HISTORY"],
  ["Investigation", "INVEST"],
  ["Nature", "NATURE"],
  ["Religion", "RELIGION"],
  ["AnimalHandling", "WIS%1"],
  ["Insight", "WIS%2"],
  ["Medicine", "WIS%3"],
  ["Perception", "WIS%4"],
  ["Survival", "WIS%5"],
  ["Deception", "CHA%1"],
  ["Intimidation", "CHA%2"],
  ["Performance", "CHA%3"],
  ["Persuasion", "CHA%4"],
];
const ABILITY_FIELDS: Record<string, string> = {
  str: "STR SORE", // sic
  dex: "DEX SCORE",
  con: "CON SCORE",
  int: "INT SCORE",
  wis: "WIS SCORE",
  cha: "CHA SCORE",
};
const TEXT: Record<string, string[]> = {
  name: ["Name"],
  background: ["Background"],
  class: ["Class"],
  species: ["Species"],
  subclass: ["Subclass"],
  level: ["Level"],
  xp: ["Experience Points"],
  ac: ["AC"],
  hp: ["Current HP"],
  hpTemp: ["Temp HP"],
  hpMax: ["Max HP"],
  hdSpent: ["Spent HD"],
  hdMax: ["MAX HD"],
  prof: ["Prof Bonus"],
  speed: ["SPEED"],
  exhaustion: ["EXHAUSTION"],
  conditions: ["Conditions and Effects"],
  size: ["Size"],
  darkvision: ["Darkvision"],
  feats: ["FEATS"],
  speciesTraits: ["TRAITS"],
  tools: ["TOOLS"],
  languages: ["LANGUAGES"],
  armorWorn: ["Armor Worn1", "Armor Worn2"],
  weapons: ["WEAPONS1", "Text Field106"],
  gear: ["EQUIPMENT1", "Text Field108"],
  consumables: ["Text Field107"],
  backstory: ["Text Field114"],
  alignment: ["Text Field115"],
  physical: ["Text Field116"],
  wealth: ["WEALTH", "WEALTH1"],
  spellFocus: ["Spellcasting Focus"],
  spellMaterials: ["Text Field0"],
  coinCP: ["COIN6", "COIN1"],
  coinSP: ["COIN7", "COIN2"],
  coinEP: ["COIN8", "COIN3"],
  coinGP: ["COIN9", "COIN4"],
  coinPP: ["COIN10", "COIN5"],
};
const CHECKS: Record<string, string> = {
  shield: "CB-Shield",
  armorLight: "CB-ARMORL",
  armorMedium: "CB-ARMORM",
  armorHeavy: "CB-ARMORH",
  armorShields: "CB-ARMORS",
  weaponSimple: "CB-WEAPONSIMPLE",
  weaponMartial: "CB-WEAPONMARTIAL",
  weaponImprovised: "CB-WEAPONIMPROVISED",
};

// The sheet fields a filled PDF holds. Empty when the PDF isn't this sheet (or is blank).
export function toSheet(f: Fields): Data {
  const str = (...names: string[]) => {
    for (const n of names) {
      const v = f.get(n);
      if (typeof v === "string") return v;
    }
    return "";
  };
  const box = (...names: string[]) => names.some((n) => f.get(n) === true);
  const out: Data = {};
  const put = (k: string, v: string | boolean) => {
    if (v !== "" && v !== false) out[k] = v;
  };
  for (const [k, names] of Object.entries(TEXT)) put(k, str(...names));
  for (const [k, name] of Object.entries(CHECKS)) put(k, box(name));
  put(
    "classFeatures",
    [str("CLASS FEATURES 1"), str("CLASS FEATURES 2")]
      .filter(Boolean)
      .join("\n\n"),
  );
  put(
    "notes",
    [str("Text Field118"), str("Text Field119")].filter(Boolean).join("\n\n"),
  );
  for (const [a, field] of Object.entries(ABILITY_FIELDS)) {
    put(a, str(field));
    put(`${a}Save`, box(`CB-${a.toUpperCase()}SAVE`) && "1");
  }
  for (const [skill, stem] of SKILLS) {
    const [prof, exp] = ["PROF", "EXP"].map(
      (t) => "CB-" + (stem.includes("%") ? stem.replace("%", t) : stem + t),
    );
    put(`sk${skill}`, box(exp) ? "2" : box(prof) ? "1" : "");
  }
  put("initProf", box("CB-INIT") && "1");
  put("inspiration", box("CB-Insp") && "1");
  for (let i = 0; i < 3; i++) {
    put(`deathSuccesses${i}`, box(`CB-death${i + 1}`));
    put(`deathFailures${i}`, box(`CB-death${i + 4}`));
  }
  // The sheet stores the ability's short name; the PDF has whatever was typed ("Wisdom", "WIS").
  const ability = str("SPELLCASTING ABILITY22").slice(0, 3).toLowerCase();
  if (ABILITY_FIELDS[ability]) put("spellAbility", ability);
  SLOTS.forEach(([total, p2, p4], i) => {
    put(`slot${i + 1}`, str(`Text Field${total}`));
    const used = (boxes: string[]) => boxes.filter((b) => box(b)).length;
    const spent = Math.max(
      used(p2.map((n) => `CB-SS${n}`)),
      used(p4.map((n) => `Check Box${n}`)),
    );
    put(`slot${i + 1}Used`, spent ? String(spent) : "");
  });
  const weapon = [
    [39, 40, 151],
    [43, 44, 152],
    [47, 48, 49],
    [51, 52, 53],
    [55, 56, 57],
    [59, 60, 61],
  ];
  let a = 0;
  weapon.forEach(([bonus, damage, notes], i) => {
    const name = str(`WEAPON NAME ${i + 1}`);
    if (!name) return;
    put(`atk${a}Name`, name);
    put(`atk${a}Bonus`, str(`Text Field${bonus}`));
    put(`atk${a}Damage`, str(`Text Field${damage}`));
    put(`atk${a}Notes`, str(`Text Field${notes}`));
    a++;
  });
  let m = 0;
  for (let i = 1; i <= 10 && m < 5; i++) {
    const item = str(`MAGIC ITEM${i}`);
    if (!item) continue;
    put(`magic${m}`, item);
    put(`magic${m}Attuned`, box(`CB-ATTUNE${i}`));
    m++;
  }
  let s = 0;
  SPELL_ROWS.forEach(
    ([level, name, time, range, notes, notes4, ...p4], row) => {
      const tf = (n: number) => (n ? str(`Text Field${n}`) : "");
      if (!tf(name)) return;
      const p = `sp${s++}`;
      put(`${p}Level`, tf(level));
      put(`${p}Name`, tf(name));
      put(`${p}Time`, tf(time));
      put(`${p}Range`, tf(range));
      put(`${p}Notes`, tf(notes) || tf(notes4));
      ["C", "R", "V", "S", "M"].forEach((c, j) => {
        // Page 2's verbal box for row 14 lost its V.
        const p2 =
          c === "V" && row === 13 ? "CB-SPELL14" : `CB-SPELL${c}${row + 1}`;
        put(`${p}${c}`, (row < 20 && box(p2)) || box(`Check Box${p4[j]}`));
      });
    },
  );
  return out;
}
