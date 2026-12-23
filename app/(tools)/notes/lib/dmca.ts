// MLSs whose sites need a DMCA notice in the footer, and the notice itself. The same list and
// matching as the script on the tracker spreadsheet: a name counts when one of its words is in the
// MLS text on its own ("ires" matches "Services (IRES)", not "requires").

const DMCA_MLS: Record<string, string[]> = {
  "Canopy MLS": ["canopy"],
  "East Central Iowa MLS": ["east central iowa"],
  "Greater Scranton MLS": ["scranton"],
  "Heartland MLS": ["heartland", "hmls"],
  "Highland Lakes Association of REALTORS": ["highland lakes"],
  "IRES MLS": ["ires"],
  "Indiana Regional MLS": ["indiana regional", "irmls"],
  "Lake Superior Area REALTORS": ["lake superior"],
  "Lawrence Board of REALTORS": ["lawrence board"],
  "MARIS": ["maris"],
  "MIBOR": ["mibor"],
  "MLSOK": ["mlsok"],
  "MRED": ["mred", "midwest real estate data"],
  "NEIRBR": ["neirbr"],
  "NWMLS": ["nwmls", "northwest multiple listing"],
  "NoCoast MLS": ["nocoast", "no coast"],
  "Northstar MLS": ["northstar"],
  "Northwest Indiana REALTORS Association": ["northwest indiana"],
  "OneKey MLS": ["onekey", "one key"],
  "PAAR MLS": ["paar"],
  "PACMLS": ["pacmls"],
  "Pike Wayne Association of Realtors": ["pike wayne", "pike/wayne", "pike-wayne"],
  "RANW MLS": ["ranw"],
  "REcolorado": ["recolorado"],
  "RMLS Alliance": ["rmls alliance"],
  "RRAR MLS": ["rrar"],
  "Realtracs": ["realtracs"],
  "South Central Kansas MLS": ["south central kansas"],
  "Southern Missouri Regional (SOMO MLS)": ["somo", "southern missouri"],
  "Southern New Mexico MLS": ["southern new mexico"],
  "Spartanburg MLS": ["spartanburg"],
  "Spokane REALTORS": ["spokane"],
  "Stellar MLS": ["stellar"],
  "Sunflower Association of REALTORS": ["sunflower"],
  "Unlock MLS (formerly ACTRIS)": ["unlock", "actris"],
};

const PATTERNS = Object.entries(DMCA_MLS).map(([name, words]) => ({ name, pattern: new RegExp(`(^|[^a-z0-9])(${words.join("|")})([^a-z0-9]|$)`, "i") }));
// The tracker asks about every row each time it's drawn, and most rows share a few MLSs.
const known = new Map<string, string[]>();

/** Which of the MLSs in this text need the notice; none when it's empty. */
export function dmcaFor(mls: string): string[] {
  let names = known.get(mls);
  if (!names) known.set(mls, (names = PATTERNS.filter((p) => p.pattern.test(mls)).map((p) => p.name)));
  return names;
}

/** The notice, ready to paste in the site's footer. */
export const DMCA_FOOTER = `<p style="margin-bottom: 20px; font-size: 14px;"><a target="_blank" rel="noopener noreferrer nofollow" href="https://d1e1jt2fj4r8r.cloudfront.net/033e4e1e-58d5-4493-952b-e2644ac23704/ef59546d-ee4a-429d-8ddd-d2d9ba0a42fd/DMCA%20Notice%20-%20Luxury%20Presence.pdf">DMCA NOTICE</a>

</p>`;
