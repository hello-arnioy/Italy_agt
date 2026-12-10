"use strict";

// TD3 passport fields are accepted only when their check digits match.
function parsePassport(text, travelDate) {
  const lines = text.toUpperCase().replace(/[«‹]/g, "<").split(/\r?\n/)
    .map(line => line.replace(/\s+/g, ""));
  const index = lines.findIndex(line => /^P[A-Z<][A-Z<]{3}/.test(line) && line.includes("<<"));
  const first = lines[index];
  const data = lines[index + 1] ?? "";
  if (!first || !/^[A-Z0-9<]{28,44}$/.test(data)) return null;
  function verified(start, end) {
    const field = data.slice(start, end);
    const sum = [...field].reduce((total, c, i) => {
      const value = c === "<" ? 0 : parseInt(c, 36);
      return total + value * [7, 3, 1][i % 3];
    }, 0);
    return String(sum % 10) === data[end];
  }
  if (!(verified(0, 9) && verified(13, 19) && verified(21, 27))) return null;
  function dateField(start, birth) {
    const digits = data.slice(start, start + 6);
    const current = Number(travelDate.slice(0, 4));
    let year = current - current % 100 + Number(digits.slice(0, 2));
    const suffix = "-" + digits.slice(2, 4) + "-" + digits.slice(4);
    if (birth && year + suffix > travelDate) year -= 100;
    if (!birth && year < current - 50) year += 100;
    return isFlightDate(year + suffix) ? year + suffix : "";
  }
  const [surname, given = ""] = first.slice(5).split("<<");
  const name = value => value.replace(/</g, " ").trim();
  return { surname: name(surname), given: name(given), number: data.slice(0, 9).replace(/<+$/, ""),
    issuing: passportRegions.get(first.slice(2, 5)), nationality: passportRegions.get(data.slice(10, 13)),
    birth: dateField(13, true), expiry: dateField(21, false), gender: ({ M: "Male", F: "Female", X: "X" })[data[20]] };
}

async function readPassportFile(file, travelDate) {
  async function recognize(image) {
    const { default: Tesseract } = await import("https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.esm.min.js");
    const worker = await Tesseract.createWorker("eng", 1, {
      workerPath: "https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js",
      corePath: "https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0",
    });
    try {
      await worker.setParameters({ tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<" });
      const result = await worker.recognize(image);
      return parsePassport(result.data.text, travelDate);
    } finally {
      await worker.terminate();
    }
  }
  if (!file.type.includes("pdf") && !/\.pdf$/i.test(file.name)) return recognize(file);
  const base = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/";
  const pdfjs = await import(base + "pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = base + "pdf.worker.min.mjs";
  const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
  try {
    const page = await pdf.getPage(1);
    const text = await page.getTextContent();
    const fields = parsePassport(text.items.map(item => (item.str || "") + (item.hasEOL ? "\n" : "")).join(""), travelDate);
    if (fields) return fields;
    const size = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(3, 2200 / Math.max(size.width, size.height)) });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
    return await recognize(canvas);
  } finally {
    await pdf.destroy();
  }
}

// ISO 3166 alpha-3 passport codes and their display-region equivalents.
const passportRegions = new Map(`AND:AD ARE:AE AFG:AF ATG:AG AIA:AI ALB:AL ARM:AM AGO:AO ATA:AQ ARG:AR ASM:AS AUT:AT AUS:AU ABW:AW ALA:AX
AZE:AZ BIH:BA BRB:BB BGD:BD BEL:BE BFA:BF BGR:BG BHR:BH BDI:BI BEN:BJ BLM:BL BMU:BM BRN:BN BOL:BO BES:BQ
BRA:BR BHS:BS BTN:BT BVT:BV BWA:BW BLR:BY BLZ:BZ CAN:CA CCK:CC COD:CD CAF:CF COG:CG CHE:CH CIV:CI COK:CK
CHL:CL CMR:CM CHN:CN COL:CO CRI:CR CUB:CU CPV:CV CUW:CW CXR:CX CYP:CY CZE:CZ DEU:DE DJI:DJ DNK:DK DMA:DM
DOM:DO DZA:DZ ECU:EC EST:EE EGY:EG ESH:EH ERI:ER ESP:ES ETH:ET FIN:FI FJI:FJ FLK:FK FSM:FM FRO:FO FRA:FR
GAB:GA GBR:GB GRD:GD GEO:GE GUF:GF GGY:GG GHA:GH GIB:GI GRL:GL GMB:GM GIN:GN GLP:GP GNQ:GQ GRC:GR SGS:GS
GTM:GT GUM:GU GNB:GW GUY:GY HKG:HK HMD:HM HND:HN HRV:HR HTI:HT HUN:HU IDN:ID IRL:IE ISR:IL IMN:IM IND:IN
IOT:IO IRQ:IQ IRN:IR ISL:IS ITA:IT JEY:JE JAM:JM JOR:JO JPN:JP KEN:KE KGZ:KG KHM:KH KIR:KI COM:KM KNA:KN
PRK:KP KOR:KR KWT:KW CYM:KY KAZ:KZ LAO:LA LBN:LB LCA:LC LIE:LI LKA:LK LBR:LR LSO:LS LTU:LT LUX:LU LVA:LV
LBY:LY MAR:MA MCO:MC MDA:MD MNE:ME MAF:MF MDG:MG MHL:MH MKD:MK MLI:ML MMR:MM MNG:MN MAC:MO MNP:MP MTQ:MQ
MRT:MR MSR:MS MLT:MT MUS:MU MDV:MV MWI:MW MEX:MX MYS:MY MOZ:MZ NAM:NA NCL:NC NER:NE NFK:NF NGA:NG NIC:NI
NLD:NL NOR:NO NPL:NP NRU:NR NIU:NU NZL:NZ OMN:OM PAN:PA PER:PE PYF:PF PNG:PG PHL:PH PAK:PK POL:PL SPM:PM
PCN:PN PRI:PR PSE:PS PRT:PT PLW:PW PRY:PY QAT:QA REU:RE ROU:RO SRB:RS RUS:RU RWA:RW SAU:SA SLB:SB SYC:SC
SDN:SD SWE:SE SGP:SG SHN:SH SVN:SI SJM:SJ SVK:SK SLE:SL SMR:SM SEN:SN SOM:SO SUR:SR SSD:SS STP:ST SLV:SV
SXM:SX SYR:SY SWZ:SZ TCA:TC TCD:TD ATF:TF TGO:TG THA:TH TJK:TJ TKL:TK TLS:TL TKM:TM TUN:TN TON:TO TUR:TR
TTO:TT TUV:TV TWN:TW TZA:TZ UKR:UA UGA:UG UMI:UM USA:US URY:UY UZB:UZ VAT:VA VCT:VC VEN:VE VGB:VG VIR:VI
VNM:VN VUT:VU WLF:WF WSM:WS YEM:YE MYT:YT ZAF:ZA ZMB:ZM ZWE:ZW`.split(/\s+/).map(pair => pair.split(":")));
passportRegions.set("D<<", "DE");
