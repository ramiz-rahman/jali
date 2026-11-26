# Data Studio's data: GCAT

These tables come from **GCAT, the General Catalog of Artificial Space Objects**, by Jonathan C. McDowell:
<https://planet4589.org/space/gcat>. Data from GCAT (J. McDowell, planet4589.org/space/gcat).

GCAT is released under the Creative Commons Attribution 4.0 licence (CC BY 4.0,
<https://creativecommons.org/licenses/by/4.0/>): "This data may be freely reproduced as long as you cite it." The app
credits it in its top bar. The data here is from GCAT's update of the date in `UPDATED`.

## What changed from GCAT's files

`scripts/build-gcat.mjs` makes these files from GCAT's own (`launch.tsv`, `satcat.tsv`, `psatcat.tsv`, `orgs.tsv`,
`sites.tsv`, `lp.tsv`, `lv.tsv`). It changes them in these ways, and in no other:

- **Only orbital launch attempts** (launch code `O…`, 1957 to now) and the payloads they carried are kept, with the
  rockets, sites, pads and organisations those name, and the countries and parent organisations those name in turn.
  Suborbital flights, missiles, rocket bodies and debris are left out.
- **Codes become words**, from GCAT's documentation: a launch's result (`OS` is "Success", `OF` "Failure"), a payload's
  purpose, sector, orbit and final status, an organisation's kind. A launch's partial success (`OS75`) is kept as its
  `success` fraction, 0.75.
- **Dates become ISO text** to the precision GCAT gives ("1957-10-04 19:28", "1958-10", "1961"). GCAT's question marks
  for uncertain dates, masses and codes are dropped, as are its asterisks for orbits once kept secret.
- **Where GCAT names several organisations** for one role (an owner "NRO/CIA", an agency "ESA/AE"), the first it lists
  is kept.
- **A rocket is a launch vehicle and variant** as GCAT lists them ("Falcon 9 FT5"), in a table called `rockets`; a launch whose variant GCAT doesn't list
  is its rocket's base entry. **A pad** is named by its site and code ("CC LC39A"), and a launch from a site under an
  older name finds its pad under the site's current one.
- Columns are renamed for reading ("Launch_Tag" is `launches.id`, "OrbPay" is `payload_t`), and a few are left out
  (citations, notes, fields GCAT has yet to fill in).

To rebuild from GCAT's current files: `node examples/data-studio/scripts/build-gcat.mjs` (it downloads them first).
