# Ajossa – Suomalainen ajokoirametsästyssimulaattori

Selainpohjainen prototyyppi suomalaisen ajokoirametsästyksen (metsäjänis & suomenajokoira) simulaatiosta.

## Käynnistysohjeet

1. Asenna riippuvuudet:
   ```bash
   npm install
   ```
2. Käynnistä kehityspalvelin:
   ```bash
   npm run dev
   ```
3. Avaa selain osoitteessa `http://localhost:3000`.

## Modulaarinen rakenne

- `src/sim/prng.ts` – Siemenluvulla ohjattu deterministinen satunnaislukugeneraattori (`SeededRandom`) ja 2D-kohina.
- `src/sim/types.ts` – Simulaation tietotyypit (maastotyypit, sää, hajujäljet, jäniksen ja koiran tilakoneet, ominaisuudet, yhteenveto).
- `src/sim/weather.ts` – Säämallit (5 suomalaista syys-/talvikeliä), maastotyyppien fysiikkakertoimet ja kellonajan apufunktiot.
- `src/sim/terrain.ts` – 3 × 3 km maastogeneraattori (kuusikot, männiköt, sekametsät, taimikot, hakkuut, pellot, suot, metsätiet, polut, ojat, korkeuserot).
- `src/sim/scent.ts` – Alueellisesti 25 × 25 m hakuruutuihin indeksoitu hajujälkijärjestelmä (`ScentGrid`) sekä metsästäjän rajallinen jälkien tarkastelu.
- `src/sim/hareAi.ts` – Itsenäinen metsäjäniksen tekoäly (yöliike, makuu, pako, paluuperä ja sivuloikka, metsäteiden käyttö, piiloutuminen).
- `src/sim/dogAi.ts` – Itsenäinen suomenajokoiran tekoäly (kaikki 9 tilaa: kytkettynä, vapaa haku, yöjäljen selvittäminen, ylösotto, ajo, hukka, hukkatyöskentely, haun jatkaminen, paluu).
- `src/sim/scenarios.ts` – Kehittäjätilan 8 toistettavaa testitilannetta kiinteillä siemenluvuilla.
- `src/sim/engine.ts` – Kiinteän aika-askeleen (`0.5 s`) simulaatiomoottori (riippumaton ruudunpäivitysnopeudesta), GPS-kaulapannan jaksotettu päivitys ja päivän tilastot.
- `src/audio/soundEngine.ts` – Web Audio API -äänimoottori (stereosuunnattu, etäisyys- ja maastovaimennettu koiran haukku sekä metsän taustaäänet; tukee oikeiden äänitiedostojen liittämistä).
- `src/render/mapRenderer.ts` – HTML5 Canvas -pohjainen suomalainen maastokartta ja kehittäjä-/jälkianalyysitasot.
- `src/components/*` & `src/App.tsx` – Suomenkielinen käyttöliittymä, GPS-koiratutka, kehittäjätila ja päivän yhteenveto.

## Dokumentoidut simulaation yksinkertaistukset

1. **Hajujälkimalli**: Hajujäljet tallennetaan diskreetteinä segmenttipisteinä (~5 m välein), joiden voimakkuus heikkenee eksponentiaalisesti ajan suhteen maaston, lämpötilan, kosteuden, sateen ja tuulen vaikutuksesta. Tuuli siirtää hajupilveä kevyesti myötätuuleen (enintään ~14 m).
2. **Näkö- ja kuulohavainnot**: Sekä jäniksen että metsästäjän havaintoetäisyydet arvioidaan lähimaaston peitteisyyskertoimen perusteella ilman täyttä 3D-näköesteiden säteenseurantaa; äänen vaimennuksessa huomioidaan maaston vaimennus, väliin osuvat korkeuserot ja tuulen suunta.
3. **Maasto ja liikkuminen**: 3 × 3 km alue on jaettu 15 × 15 m soluihin sekä vektoriobjekteihin (tiet, polut, ojat), mikä mahdollistaa helpon siirtymisen myöhemmin tarkempiin tai ulkoisiin Maanmittauslaitoksen kartta-aineistoihin.
4. **Äänimaailma**: Ensimmäisessä prototyypissä koiran haukku tuotetaan Web Audio API -synteesillä satunnaistetuin formantti- ja sävelkorkeusvariaatioin. `SoundEngine.registerBarkSample()` mahdollistaa oikeiden äänitteiden käyttöönoton suoraan.
