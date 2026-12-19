import React, { useState } from 'react';
import {
  BookOpen,
  Compass,
  Crosshair,
  Dog,
  FolderArchive,
  HelpCircle,
  Map as MapIcon,
  Rabbit,
  Trophy,
  X,
} from 'lucide-react';
import { LanguageSwitcher, useI18n } from '../i18n';
import { Language } from '../i18n/simTranslator';

interface GuideModalProps {
  onClose: () => void;
}

type GuideSectionId =
  | 'overview'
  | 'modes'
  | 'terrain'
  | 'wildlife'
  | 'hounds'
  | 'controls'
  | 'kennel';

interface GuideSectionMeta {
  id: GuideSectionId;
  titleFi: string;
  titleEn: string;
  icon: React.ReactNode;
}

const SECTIONS: GuideSectionMeta[] = [
  { id: 'overview', titleFi: '1. Pelin perusidea', titleEn: '1. Core Concept', icon: <HelpCircle className="h-4 w-4" /> },
  { id: 'modes', titleFi: '2. Pelimuodot & Ajokoe', titleEn: '2. Modes & AJOK Trial', icon: <Trophy className="h-4 w-4" /> },
  { id: 'terrain', titleFi: '3. Kartat, MML & Sää', titleEn: '3. Maps, MML & Weather', icon: <MapIcon className="h-4 w-4" /> },
  { id: 'wildlife', titleFi: '4. Riistalajit', titleEn: '4. Wildlife Species', icon: <Rabbit className="h-4 w-4" /> },
  { id: 'hounds', titleFi: '5. Koirarodut & Tutka', titleEn: '5. Breeds & GPS Collar', icon: <Dog className="h-4 w-4" /> },
  { id: 'controls', titleFi: '6. Ohjaus & Ampuminen', titleEn: '6. Controls & Shooting', icon: <Crosshair className="h-4 w-4" /> },
  { id: 'kennel', titleFi: '7. Tarha, Tallennus & Testaus', titleEn: '7. Kennel, Saves & Dev', icon: <FolderArchive className="h-4 w-4" /> },
];

const SectionBlock: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="rounded-lg border border-[#E1E5DF] bg-white p-4 space-y-2">
    <h3 className="font-display text-sm font-bold text-[#1A201C]">{title}</h3>
    <div className="space-y-2 text-xs leading-relaxed text-[#3C463F]">{children}</div>
  </div>
);

const InfoCallout: React.FC<{ title: string; tone?: 'green' | 'amber'; children: React.ReactNode }> = ({
  title,
  tone = 'green',
  children,
}) => (
  <div
    className={`rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed ${
      tone === 'amber'
        ? 'border-[#E6D5A9] bg-[#FFFDF7] text-[#78350F]'
        : 'border-[#2F5233]/30 bg-[#EDF3EE] text-[#234127]'
    }`}
  >
    <div className="font-semibold">{title}</div>
    <div className="mt-1">{children}</div>
  </div>
);

export const GuideModal: React.FC<GuideModalProps> = ({ onClose }) => {
  const { lang, t } = useI18n();
  const [activeSection, setActiveSection] = useState<GuideSectionId>('overview');

  const renderSectionContent = (id: GuideSectionId, l: Language) => {
    const isEn = l === 'en';

    switch (id) {
      case 'overview':
        return (
          <div className="space-y-3">
            <SectionBlock title={isEn ? 'What is Ajossa?' : 'Mikä on Ajossa?'}>
              <p>
                {isEn
                  ? 'Ajossa is a realistic Finnish hound hunting and field-trial simulator set in 3 × 3 – 5 × 5 km topographic terrain. Before you arrive at dawn, wildlife feeds during the night (starting at 02:30), laying genuine scent trails across forests, mires, ditches, and fields before bedding down for the day.'
                  : 'Ajossa on realistinen suomalainen ajokoirametsästys- ja ajokoesimulaattori 3 × 3 – 5 × 5 km kokoisessa maastossa. Ennen saapumistasi aamulla riista ruokailee yöllä (klo 02:30 alkaen) ja jättää maastoon aidot, ajan ja sään mukana haalistuvat yöjäljet ennen päivämakuulle asettumista.'}
              </p>
              <p>
                {isEn
                  ? 'Neither the hunter nor the hound knows where the game is hiding. The hound works independently using scent nodes, wind drift, and memory, while you read the terrain, follow the GPS collar and directional barking audio, choose stand spots, and take safe shots.'
                  : 'Metsästäjä eikä koira näe riistan sijaintia suoraan. Koira työskentelee itsenäisesti hajujälkien, tuulen ja muistin varassa, ja sinä seuraat tilannetta MML-tyyliseltä maastokartalta, GPS-tutkalta sekä suuntakuuluvasta haukusta.'}
              </p>
            </SectionBlock>

            <SectionBlock title={isEn ? 'Typical Hunting Day Flow' : 'Tyypillinen päivän kulku'}>
              <ol className="list-decimal space-y-1.5 pl-4">
                <li>
                  {isEn
                    ? 'On the start screen, select Game Mode (Single Hunt or Career Mode), Session Mode (Hunting Day or AJOK Trial), map, and hound from your kennel.'
                    : 'Valitse aloituksessa pelimuoto (Yksittäinen jahti tai Uramoodi), päivän muoto (Metsästyspäivä tai Ajokoe), kartta sekä koira tarhasta.'}
                </li>
                <li>
                  {isEn
                    ? 'You arrive by a forest road at sunrise with your hound on leash. Click "Release hound" to start free search.'
                    : 'Saavut aamuhämärässä tien varteen koira kytkettynä. Paina "Päästä koira irti", jolloin koira aloittaa vapaan haun.'}
                </li>
                <li>
                  {isEn
                    ? 'Use time speed controls (Pause, 1×, 2×, 5×, 10×, 20×) to speed up quiet search phases and slow back to 1× when the hound jumps quarry.'
                    : 'Säädä ajan nopeutta (Tauko, 1×–20×) hakuvaiheessa ja hidasta 1×-vauhtiin, kun ajo tai kiihkeä jälkityö alkaa.'}
                </li>
                <li>
                  {isEn
                    ? 'Move into good stand spots near crossings, ditches, or field edges—or let the hound work checks and drive until dusk or until you end the day.'
                    : 'Siirry hyville passipaikoille kulku-urien, ojien tai pellonreunojen tuntumaan — tai seuraa ajoa hämärään saakka ja lopeta päivä halutessasi.'}
                </li>
              </ol>
            </SectionBlock>

            <InfoCallout title={isEn ? 'Audio Tip' : 'Äänivinkki'}>
              {isEn
                ? 'Enable sound (headphones recommended) to hear directional barking! The hound’s bark sounds left, right, closer, or farther away depending on distance, terrain cover, ridges, and wind direction.'
                : 'Pidä äänet päällä (kuulokkeet suositeltavia): Web Audio -äänimaailma toistaa koiran haukun suunnasta riippuen vasemmalta tai oikealta, ja maaston peitteisyys, harjanteet sekä tuuli vaimentavat ääntä aidosti.'}
            </InfoCallout>
          </div>
        );

      case 'modes':
        return (
          <div className="space-y-3">
            <SectionBlock title={isEn ? 'Single Hunt vs. Career Mode' : 'Yksittäinen jahti vs. Uramoodi'}>
              <p>
                <strong>{isEn ? 'Single Hunt:' : 'Yksittäinen jahti:'}</strong>{' '}
                {isEn
                  ? 'Pick any map, any weather preset, and any seed freely. Great for testing conditions or practicing with your single-hunt kennel.'
                  : 'Valitse vapaasti mikä tahansa kartta, sääolosuhde ja siemenluku yksittäisen päivän pelaamiseen.'}
              </p>
              <p>
                <strong>{isEn ? 'Career Mode:' : 'Uramoodi:'}</strong>{' '}
                {isEn
                  ? 'Progress linearly through authentic Finnish hunting seasons from August 20 to the end of February (~28 weeks). Every completed hunting day or AJOK trial advances the calendar by 1 week with seasonally realistic weather, snow depth, and daylight hours.'
                  : 'Etenee lineaarisesti kaudesta toiseen 20. elokuuta aina helmikuun loppuun saakka (~28 viikkoa). Jokainen pelattu jahti- tai koepäivä vie kalenteria viikon eteenpäin, ja sää sekä valoisa aika seuraavat vuodenaikaa.'}
              </p>
              <p>
                {isEn
                  ? 'At the close of February, the season concludes with a summary, every hound in your Career kennel ages by +1 year, and a fresh season opens on August 20. Career has its own dedicated kennel and save file.'
                  : 'Helmikuun lopussa kausi päättyy, saat kausiyhteenvedon ja kaikki uratarhan koirat vanhenevat vuodella ennen uuden kauden alkua 20.8. Uramoodilla on oma erillinen koiratarhansa.'}
              </p>
            </SectionBlock>

            <SectionBlock title={isEn ? 'AJOK Field Trial Rules' : 'Ajokokeen (AJOK) säännöt pelissä'}>
              <p>
                {isEn
                  ? 'In an AJOK trial you carry no firearm. The judges evaluate two 120-minute drive heats within a shared 240-minute total search budget.'
                  : 'Ajokokeessa ei ole asetta mukana. Tuomarit arvostelevat kaksi enintään 120 minuutin ajoerää yhteensä 240 minuutin kokonaishakuajan puitteissa.'}
              </p>
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  <strong>{isEn ? 'Drive Points (max 70):' : 'Ajoaikapisteet (max 70 p):'}</strong>{' '}
                  {isEn
                    ? 'Earned from approved barking drive minutes across both heats (loss gaps under 5 minutes count toward continuous drive; gaps over 5 minutes are deducted).'
                    : 'Kertyvät hyväksytyistä ajominuuteista molemmilta eriltä (alle 5 min katkokset luetaan ajoon, yli 5 min hukat vähennetään).'}
                </li>
                <li>
                  <strong>{isEn ? 'Traits & Penalties:' : 'Ominaisuuspisteet ja virheet:'}</strong>{' '}
                  {isEn
                    ? 'Search (1–10), Voice (1–10), Driving Skill (1–10), plus penalties for Search Looseness & Drive Looseness (0–10 each) and 1–5 extra attribute ratings.'
                    : 'Haku (1–10), Haukku (1–10) ja Ajotaito (1–10), sekä mahdolliset miinukset hakulöysyydestä ja ajolöysyydestä (0–10) ja 1–5 lisäominaisuusarviot.'}
                </li>
                <li>
                  <strong>{isEn ? 'Heat 1 → Heat 2:' : 'Siirtyminen 2. erään:'}</strong>{' '}
                  {isEn
                    ? 'After Heat 1 ends (120 min reached or recalled and leashed), click "Move to Heat 2 Sector" to relocate with the judges to fresh ground before releasing for Heat 2.'
                    : 'Kun 1. erä päättyy (120 min täyttyy tai kytket koiran), paina "Siirry 2. erän maastoon" siirtyäksesi tuomarien kanssa uuteen maastonkohtaan ja laske koira 2. erään.'}
                </li>
                <li>
                  <strong>{isEn ? 'Predators in AJOK:' : 'Pedot ajokokeessa:'}</strong>{' '}
                  {isEn
                    ? 'Driving a red fox for over 30 minutes disqualifies the hound from the hare trial. If the hound stops to bay a raccoon dog, the trial and search clocks pause automatically—walk within 28 m to dispatch or chase off the raccoon dog (or recall the hound) to resume.'
                    : 'Yli 30 minuutin kettuajo johtaa sulkemiseen jäniskokeessa. Jos koira jää supikoiran seisontahaukkuun, koe- ja hakuaika pysähtyvät automaattisesti — mene alle 28 m päähän lopettamaan tai päästämään supi pois, tai kutsu koira luokse.'}
                </li>
              </ul>
            </SectionBlock>
          </div>
        );

      case 'terrain':
        return (
          <div className="space-y-3">
            <SectionBlock title={isEn ? 'Five Hunting Maps (3 × 3 – 5 × 5 km)' : 'Viisi kartta-aluetta (3 × 3 – 5 × 5 km)'}>
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  <strong>Salokangas:</strong>{' '}
                  {isEn
                    ? 'Classic woodland wilderness with spruce stands, thickets, bogs, pine ridges, and forest roads. Prime mountain hare habitat.'
                    : 'Perinteinen metsämaasto: laajoja kuusikoita, taimikoita, suonotkoja, harjanteita ja metsäautoteitä. Klassinen metsäjänismaasto.'}
                </li>
                <li>
                  <strong>Peltokylä:</strong>{' '}
                  {isEn
                    ? 'Open agricultural valley with wide fields, straight farm tracks, main ditches, and woodland cover islands. Ideal for European hare.'
                    : 'Laaja peltomaisema suorine peltoteineen, valtaojineen ja metsäsaarekkeineen. Erinomainen rusakkomaasto.'}
                </li>
                <li>
                  <strong>Pöyrysjärvi:</strong>{' '}
                  {isEn
                    ? 'Built on real MML 10m elevation data (L4414): Vohlanmäki and Palomäki (80.0 m) ridges, Hilsdal, Vehkomaa, and Jokiranta fields, and drained Pyöräsuo, Sammalsuo, and Pöyryssuo mires around Pöyrysjärvi (61.4 m).'
                    : 'Rakennettu aidosta MML 10 m korkeusmallista (L4414): Vohlanmäen ja Palomäen (80,0 m) selänteet, Hilsdalin, Vehkomaan ja Jokirannan pellot sekä Pyöräsuon, Sammalsuon ja Pöyryssuon suot Pöyrysjärvineen (61,4 m).'}
                </li>
                <li>
                  <strong>Riihioja (5 × 5 km):</strong>{' '}
                  {isEn
                    ? 'Authentic 1:1 MML topographic map pack (L4414L, 5 × 5 km): Pöyrysjärvi and Pöyryssuo, Männistönkulma, Riihioja, Soidinsuo, and Pakaan asema with real roads, railway, ditches, lakes, and rocky ridges.'
                    : 'Aito 1:1 MML-maastokarttapaketti (5 × 5 km, L4414L): Pöyrysjärvi ja Pöyryssuo, Männistönkulma, Riihioja, Soidinsuo ja Pakaan asema teineen, rautateineen, ojineen ja kallioselänteineen.'}
                </li>
                <li>
                  <strong>Kangasmäki:</strong>{' '}
                  {isEn
                    ? 'Built on real MML 10m elevation data (L4414) from Murto to Kangasmäki and Peltola: Niemenoja brook, steep rocky ridges (over 90 m), wide farmlands, drained boggy woods, and the Harjula and Hakamäki areas.'
                    : 'Rakennettu aidosta MML 10 m korkeusmallista (L4414) Murrosta Kangasmäkeen ja Peltolaan: Niemenojan puro, jyrkät kallioselänteet (yli 90 m), laajat peltoaukeat, ojitetut korvet sekä Harjulan ja Hakamäen tienoot.'}
                </li>
              </ul>
            </SectionBlock>

            <SectionBlock title={isEn ? 'Reading the MML Topographic Map' : 'MML-kartan lukeminen'}>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="flex items-center gap-2">
                  <span className="h-3.5 w-3.5 shrink-0 rounded border border-[#6A562C] bg-[#F2CF66]" />
                  <span>{isEn ? 'Field (PELTO): open, windy, great night feeding' : 'Pelto: avoin, tuulinen, hyvä yöruokailupaikka'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3.5 w-3.5 shrink-0 rounded border border-[#367A9E] bg-[#E9F3F6]" />
                  <span>{isEn ? 'Mire (SUO): soft footing, blue hatching' : 'Suo: pehmeä kulkea, sininen vaakaviivoitus'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3.5 w-3.5 shrink-0 rounded border border-[#4E7A45] bg-[#C4DEB9]" />
                  <span>{isEn ? 'Sapling thicket (TAIMIKKO): dense cover, short sight' : 'Taimikko: tiheä suoja, lyhyt näkyvyys'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3.5 w-3.5 shrink-0 rounded border border-[#688B60] bg-[#DEEBDC]" />
                  <span>{isEn ? 'Spruce forest (KUUSIKKO): strong scent hold, shaded' : 'Kuusikko: hyvä haju ja yleinen makuupaikka'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3.5 w-3.5 shrink-0 rounded border border-[#1D1614] bg-[#D63826]" />
                  <span>{isEn ? 'Roads (METSATIE / PELTOTIE): fast run, weak scent' : 'Tiet: nopea juosta, haju katoaa nopeasti'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3.5 w-3.5 shrink-0 rounded border border-[#0B74C4] bg-[#1872B8]" />
                  <span>{isEn ? 'Ditches (OJA): break trails, common fox/hare routes' : 'Ojat: katkaisevat jälkeä, riistan suosimia linjoja'}</span>
                </div>
              </div>
              <p className="pt-1">
                {isEn
                  ? 'Contour lines mark 5 m intervals (bold brown every 20 m with elevation labels). Steep hills and dense spruce muffling reduce how far you hear the hound.'
                  : 'Korkeuskäyrät ovat 5 m välein (pääkäyrät 20 m välein korkeusluvuilla). Korkeat harjanteet ja tiheä kuusikko vaimentavat haukun kuuluvuutta.'}
              </p>
            </SectionBlock>

            <SectionBlock title={isEn ? 'Weather & Scent Effects' : 'Sää ja hajun säilyminen'}>
              <p>
                {isEn
                  ? 'Moist, cool autumn mornings hold scent best. Rain washes night trails away rapidly. Bitter frost (-11 °C) dries the air and drains non-cold-hardy hounds faster. Strong wind drifts scent downwind (air-scenting hounds can wind bedded quarry from leeward) and carries barking poorly upwind.'
                  : 'Kostea ja viileä syysaamu säilyttää hajut parhaiten. Sade huuhtoo yöjäljet nopeasti. Kireä pakkanen kuivattaa ilmaa ja rasittaa herkemmin kylmänarkaa koiraa. Kova tuuli kuljettaa hajua myötätuuleen ja vaikeuttaa haukun kuulemista vastatuuleen.'}
              </p>
            </SectionBlock>
          </div>
        );

      case 'wildlife':
        return (
          <div className="space-y-3">
            <SectionBlock title={isEn ? 'Four Simulated Species' : 'Neljä riistalajia'}>
              <div className="space-y-2.5">
                <div>
                  <div className="font-semibold text-[#1A201C]">
                    {isEn ? 'Mountain Hare (Metsäjänis)' : 'Metsäjänis'}
                  </div>
                  <p>
                    {isEn
                      ? 'Favors spruce stands, thickets, and mire edges. Moves effortlessly in deep snow and runs circling loops in its home range. Experienced hares frequently use double-backs (paluuperä) and side-leaps to break the trail and create checks.'
                      : 'Suosii kuusikoita, taimikoita ja suonreunoja. Kulkee kevyesti hangella ja kiertää kotipiirissään lenkkejä. Kokeneet yksilöt tekevät säännöllisesti paluuperiä ja sivuloikkia eksyttääkseen koiran.'}
                  </p>
                </div>

                <div>
                  <div className="font-semibold text-[#1A201C]">
                    {isEn ? 'European Hare (Rusakko)' : 'Rusakko'}
                  </div>
                  <p>
                    {isEn
                      ? 'Found around open fields and farm tracks (especially in Peltokylä, Riihioja, and Kangasmäki). Faster on open ground, runs straighter lines, and readily takes to roads and tracks—making road work and line steadiness crucial.'
                      : 'Viihtyy peltoaukeilla ja peltoteiden varsilla (erityisesti Peltokylässä, Riihiojalla ja Kangasmäellä). Juoksee nopeasti ja suoraviivaisemmin pitkin teitä ja peltoja, mikä testaa koiran tie- ja estetyöskentelyä.'}
                  </p>
                </div>

                <div>
                  <div className="font-semibold text-[#1A201C]">
                    {isEn ? 'Red Fox (Kettu)' : 'Kettu'}
                  </div>
                  <p>
                    {isEn
                      ? 'Rare predator that follows ditches, field borders, and roads over wide distances within the map. High predator-drive hounds will switch onto hot fox trails. A driven fox eventually heads to ground in a den, boulder crevice, barn base, or road culvert.'
                      : 'Harvinaisempi peto, joka seuraa ojia, pellonlaitoja ja teitä laajoilla kaarroksilla. Petoverinen koira voi vaihtaa ketunjäljelle jopa kesken jänisajon. Ajettu kettu hakeutuu lopulta luolaan, louhikkoon, ladon alle tai tierumpuun.'}
                  </p>
                </div>

                <div>
                  <div className="font-semibold text-[#1A201C]">
                    {isEn ? 'Raccoon Dog (Supikoira)' : 'Supikoira'}
                  </div>
                  <p>
                    {isEn
                      ? 'Slow and heavily scented. If the hound has moderate-to-high predator drive, it quickly catches up and holds the raccoon dog in a stationary baying standoff (Seisontahaukku). Very bold hounds may dispatch it themselves when you approach.'
                      : 'Hidas ja vahvahajuinen. Riittävän petoverinen koira saavuttaa sen nopeasti ja pysäyttää sen paikalleen seisontahaukkuun. Hyvin petoverinen ja rohkea koira voi lopettaa supin itse ohjaajan saapuessa lähelle.'}
                  </p>
                </div>
              </div>
            </SectionBlock>
          </div>
        );

      case 'hounds':
        return (
          <div className="space-y-3">
            <SectionBlock title={isEn ? 'Finnish Hound vs. Russian Hound' : 'Suomenajokoira vs. Venäjänajokoira'}>
              <p>
                <strong>{isEn ? 'Finnish Hound (Suomenajokoira):' : 'Suomenajokoira:'}</strong>{' '}
                {isEn
                  ? 'Balanced, methodical ground-trailer and persistent check-solver. Holds tough, long drives without quitting checks prematurely.'
                  : 'Tasapainoinen, jälkitarkka ja sitkeä perusajuri, joka työskentelee hukalla pitkäjänteisesti myös pitkän ajon jälkeen.'}
              </p>
              <p>
                <strong>{isEn ? 'Russian Hound (Venäjänajokoira):' : 'Venäjänajokoira:'}</strong>{' '}
                {isEn
                  ? 'Slightly faster drive pace, stronger air-scenting (often casts wider brisk rings around night trails), superior frost tolerance, faster skill/obedience progression, and generally higher predator drive—sometimes so strong that fox or raccoon dog scent completely overrides hare scent. However, when tired after a long drive, it may abandon tough checks slightly sooner.'
                  : 'Hieman ripeämpi ajovauhti, vahvempi ilmavainu (tekee herkemmin vauhdikkaita remuamiskehiä), parempi pakkasensieto sekä helpompi koulutettavuus ja tottelevaisuus. Usein myös selvästi petoverisempi — toisinaan niin paljon, että pedon haju pesee jäniksen jäljen mennen tullen. Pitkän ajon päätteeksi luovuttaa hukalla hieman suomenajokoiraa herkemmin.'}
              </p>
            </SectionBlock>

            <SectionBlock title={isEn ? 'Hound AI States & Traits' : 'Koiran työskentelyvaiheet ja ominaisuudet'}>
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  <strong>{isEn ? 'Free Search → Night Trail:' : 'Vapaa haku → Yöjäljen selvitys:'}</strong>{' '}
                  {isEn
                    ? 'Hound casts in promising cover. On an overnight trail, voice sensitivity & honesty determine whether it stays silent or gives measured cold-trailing barks.'
                    : 'Koira hakee laajenevin kaarroksin peitteisestä maastosta. Yöjäljellä haukkuherkkyys ja rehellisyys ratkaisevat, eteneekö se äänettä vai herätellen.'}
                </li>
                <li>
                  <strong>{isEn ? 'Jump & Full Drive:' : 'Ylösotto ja täysi ajo:'}</strong>{' '}
                  {isEn
                    ? 'Once jumped, barking cadence rises sharply (shown in red on the GPS track and bark timeline). Expressive voices reflect how close the hound is behind the quarry.'
                    : 'Riistan noustessa ylös alkaa tiheä ajohaukku (näkyy punaisena GPS-reitillä ja haukkuhistoriassa). Kertova haukku paljastaa ajon läheisyyden.'}
                </li>
                <li>
                  <strong>{isEn ? 'Checks (Hukka):' : 'Hukka ja hukkatyöskentely:'}</strong>{' '}
                  {isEn
                    ? 'On roads, ditches, or double-backs, the hound overshoots briefly, pauses, then backtracks its own line and casts expanding search rings to recover the scent.'
                    : 'Teillä, ojilla tai paluuperissä koira saattaa ajaa hieman yli, pysähtyy tarkistamaan ja palaa sitten omia jälkiään sekä laajentaa rengashakua hukan selvittämiseksi.'}
                </li>
              </ul>
            </SectionBlock>

            <SectionBlock title={isEn ? 'GPS Collar & Bark Timeline' : 'Koiratutka ja haukkuhistoria'}>
              <p>
                {isEn
                  ? 'The GPS collar updates periodically (default every 12 s), so the map marker shows the hound’s latest GPS ping rather than exact real-time position. The 15-minute Bark History chart distinguishes drive barking (red) from cold-trailing (rose).'
                  : 'Koiratutka päivittyy paikannusvälin mukaan (oletuksena 12 s), joten karttapiste kuvaa viimeisintä GPS-paikannusta. 15 minuutin haukkuhistoriapalkki erottelee ajohaukun (punainen) ja yöjäljen herättelyn (ruusu).'}
              </p>
            </SectionBlock>
          </div>
        );

      case 'controls':
        return (
          <div className="space-y-3">
            <SectionBlock title={isEn ? 'Map Navigation & Field Tools' : 'Kartan ohjaus ja maastotyökalut'}>
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  <strong>{isEn ? 'Pan & Zoom:' : 'Panorointi ja zoomaus:'}</strong>{' '}
                  {isEn
                    ? 'Drag anywhere on the map to pan; use mouse wheel or + / − buttons to zoom. Use the crosshair and radio buttons to center on the hunter or hound GPS.'
                    : 'Raahaa karttaa hiirellä tai kosketuksella liikkuaksesi näkymässä; zoomaa rullalla tai +/− -painikkeilla. Keskitä näkymä metsästäjään tai koiran GPS-pisteeseen pikapainikkeilla.'}
                </li>
                <li>
                  <strong>{isEn ? 'Move (Siirry):' : 'Siirry-työkalu:'}</strong>{' '}
                  {isEn
                    ? 'Click anywhere on the map to walk there. Click "Hold position" to stop immediately (being stationary improves shooting stability and reduces noise).'
                    : 'Klikkaa karttaa kävelläksesi haluamaasi pisteeseen. Paina "Odota paikallaan" pysähtyäksesi heti (paikallaan oleva ampuja on vakaampi).'}
                </li>
                <li>
                  <strong>{isEn ? 'Stand (Passi):' : 'Passi-työkalu:'}</strong>{' '}
                  {isEn
                    ? 'Select Passi and hover over the map to preview sight range, sound audibility, and nearby crossing corridors before clicking to place a numbered stand.'
                    : 'Valitse Passi ja liikuta osoitinta kartalla nähdäksesi näkyvyyssäteen, kuuluvuuden ja läheiset kulku-urat (tiet, ojat, metsänreunat) ennen passin merkitsemistä.'}
                </li>
                <li>
                  <strong>{isEn ? 'Inspect Tracks & Marker:' : 'Jälkien tutkinta ja Merkintä:'}</strong>{' '}
                  {isEn
                    ? 'Click "Inspect tracks" to examine fresh prints at your current spot (shows species hint, freshness, and travel direction). Use "Marker" to pin spots of interest.'
                    : 'Paina "Tutki jäljet" tarkastaaksesi nykyisen paikkasi jäljet (lajivihje, tuoreus ja kulkusuunta). Merkintä-työkalulla voit lisätä omia karttapisteitä.'}
                </li>
                <li>
                  <strong>{isEn ? 'Hound Commands:' : 'Koiran komennot:'}</strong>{' '}
                  {isEn
                    ? 'Release hound, Recall hound (obedience determines whether it breaks off a hot drive immediately), and Leash hound once within 28 m.'
                    : 'Päästä irti, Kutsu koiraa (tottelevaisuus määrää kuinka nopeasti koira irtoaa ajosta) ja Ota kiinni koiran tultua alle 28 m päähän.'}
                </li>
              </ul>
            </SectionBlock>

            <SectionBlock title={isEn ? 'Shooting Window, Wounded Quarry & Auto-Shoot' : 'Ampuminen, haavakot ja automaattiampuminen'}>
              <p>
                {isEn
                  ? 'When driven game enters shotgun range with clear sight, the Shot Opportunity panel opens. It has no countdown timer—it stays open until the animal moves beyond 56 m or vanishes into thick cover.'
                  : 'Kun riista saapuu näköyhteyden ja ampumaetäisyyden sisään, avautuu ampumatilanne. Tilanteessa ei ole keinotekoista aikarajaa, vaan ikkuna pysyy auki kunnes riista siirtyy yli 56 m päähän tai katoaa näköpiiristä.'}
              </p>
              <ul className="list-disc space-y-1 pl-4">
                <li>
                  {isEn
                    ? 'Check the Clean Kill / Wound / Miss odds and the Hound Safety Warning (avoid shooting if the hound is close behind the quarry!).'
                    : 'Seuraa Kaato / Haavakko / Ohi -todennäköisyyksiä sekä ampumalinjan varoitusta, jos koira on aivan riistan kannoilla.'}
                </li>
                <li>
                  {isEn
                    ? 'Standing still boosts accuracy. If a shot wounds the quarry, it bolts into dense cover—either walk there to recover it or let the hound locate and verify the harvest.'
                    : 'Paikallaan seisominen parantaa osumatarkkuutta. Haavakko pakenee tiheikköön — voit jäljittää sen itse tai antaa koiran löytää ja varmistaa saaliin.'}
                </li>
                <li>
                  {isEn
                    ? 'Auto-shoot can be toggled on the start screen if you prefer the hunter to automatically take clean, hound-safe shots.'
                    : 'Automaattiampumisen voi kytkeä päälle aloituksessa, jolloin metsästäjä ampuu automaattisesti hyvän ja koiraturvallisen hollipaikan tullessa.'}
                </li>
              </ul>
            </SectionBlock>
          </div>
        );

      case 'kennel':
        return (
          <div className="space-y-3">
            <SectionBlock title={isEn ? 'Kennel, Progression & Naming' : 'Koiratarha, kehitys ja nimeäminen'}>
              <p>
                {isEn
                  ? 'Every hound has a verbal skill profile and an individual hunt diary. After a valid hunt or AJOK trial (at least 60 s duration and 80 m covered without Dev Mode), skills roll 1d100 progression checks against current skill levels and record breakthroughs in the diary.'
                  : 'Jokaisella koiralla on sanallinen taitoprofiili ja oma jahtipäiväkirja. Jokaisen virallisen jahti- tai koepäivän jälkeen koiran taidot (mm. haku, yöjälki, ajovarmuus, hukkatyöskentely, rehellisyys, tottelevaisuus) arvioidaan kehitysheitoilla ja kirjataan päiväkirjaan.'}
              </p>
              <p>
                {isEn
                  ? 'You can recruit new young Finnish or Russian Hound trainees in the kennel, optionally typing a custom name before recruiting—or rename any hound anytime via the pencil icon next to its name.'
                  : 'Voit hankkia tarhaan uusia nuoria koulutettavia suomen- tai venäjänajokoiria, antaa niille oman nimen jo hankintavaiheessa (tai jättää tyhjäksi arvontaa varten) sekä muokata koiran nimeä myöhemmin kynäpainikkeesta.'}
              </p>
            </SectionBlock>

            <SectionBlock title={isEn ? 'Saving & Transferring (.json)' : 'Tallennus ja varmuuskopiointi (.json)'}>
              <p>
                {isEn
                  ? 'Your active session, single-hunt kennel, and Career progress save automatically in your browser. To move your hounds or progress to another computer, export a .json file from the kennel or top bar (single hound, whole kennel, in-progress hunt, or full Career save) and load it on any device.'
                  : 'Keskeneräinen jahti, yksittäistarha ja uramoodi tallentuvat automaattisesti selaimeen. Voit lisäksi tallentaa yksittäisen koiran, koko tarhan, keskeneräisen jahdin tai koko uramoodin .json-tiedostoksi ja ladata sen toisella koneella.'}
              </p>
            </SectionBlock>

            <InfoCallout title={isEn ? 'Developer Mode (Dev Mode)' : 'Kehittäjätila'} tone="amber">
              {isEn
                ? 'Enabling Dev Mode opens the Developer View tab showing live scent nodes, hare home ranges/beds/dens, simulation sliders, and reproducible test scenarios. Any day or trial where Dev Mode was enabled is logged strictly as Unofficial—awarding no skill progression, harvests, or official AJOK prizes.'
                : 'Kehittäjätila avaa näkymän, jossa voit tarkastella hajujälkiä, riistan elinalueita ja luolia, säätää simulaatioparametreja sekä ladata toistettavia testitilanteita. Jos kehittäjätila on ollut päällä päivän aikana, päivä kirjautuu vain epävirallisena ilman kokemuspisteitä, kaatomerkintöjä tai virallista koepalkintoa.'}
            </InfoCallout>
          </div>
        );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#141A16]/65 p-3 sm:p-4 backdrop-blur-xs">
      <div className="flex max-h-[calc(100dvh-1rem)] sm:max-h-[calc(100dvh-1.5rem)] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-[#D4D9D2] bg-[#FAFBF9] shadow-xl">
        {/* Otsikkopalkki */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#E3E7E1] px-4 py-3 sm:px-6 sm:py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#2F5233]/25 bg-[#EDF3EE] text-[#2F5233]">
              <Compass className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#1A201C] sm:text-lg truncate">{t.guideModalTitle}</h2>
              <p className="text-xs text-[#5A655E] truncate">{t.guideModalSubtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <LanguageSwitcher compact />
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg p-1.5 text-[#5A655E] hover:bg-[#ECEEE9] hover:text-[#1A201C]"
              title={t.closeBtn}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Sisältö: Vasen aihevalikko + Oikea lukuosa */}
        <div className="grid min-h-0 flex-1 md:grid-cols-[230px_1fr]">
          <nav
            aria-label={t.guideModalTitle}
            className="flex shrink-0 gap-1 overflow-x-auto border-b border-[#E3E7E1] bg-[#F3F5F1] p-2.5 md:flex-col md:overflow-x-visible md:overflow-y-auto md:border-b-0 md:border-r md:p-3"
          >
            {SECTIONS.map((sec) => {
              const active = sec.id === activeSection;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors whitespace-nowrap md:whitespace-normal ${
                    active
                      ? 'border-[#2F5233] bg-white text-[#1A201C] shadow-xs'
                      : 'border-transparent text-[#434D46] hover:bg-white/60 hover:text-[#1A201C]'
                  }`}
                >
                  <span className={active ? 'text-[#2F5233]' : 'text-[#66726A]'}>{sec.icon}</span>
                  <span>{lang === 'en' ? sec.titleEn : sec.titleFi}</span>
                </button>
              );
            })}
          </nav>

          <div className="min-h-0 overflow-y-auto p-4 sm:p-5">
            {renderSectionContent(activeSection, lang)}
          </div>
        </div>

        {/* Alatunniste */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[#E3E7E1] bg-[#FAFBF9] px-4 py-3 sm:px-6">
          <div className="flex items-center gap-1.5 text-[11px] text-[#5A655E]">
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-[#2F5233]" />
            <span>{lang === 'en' ? 'Tip: Switch FI / EN above anytime' : 'Vinkki: Voit vaihtaa ohjeen kielen ylhäältä (FI / EN)'}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] shrink-0 rounded-lg bg-[#28312B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1A201C]"
          >
            {t.closeBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
