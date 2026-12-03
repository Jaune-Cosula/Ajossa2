import { TestScenarioId } from './types';

export interface TestScenarioMeta {
  id: TestScenarioId;
  nameFi: string;
  descriptionFi: string;
  seed: number;
}

export const TEST_SCENARIOS: TestScenarioMeta[] = [
  {
    id: 'STANDARD_MORNING',
    nameFi: 'Normaali aamu ja haku',
    descriptionFi: 'Yöjäljet simuloitu ennakkoon, koira kytkettynä tien varressa.',
    seed: 194501,
  },
  {
    id: 'NIGHT_TRAIL_WORK',
    nameFi: 'Yöjäljen selvittäminen',
    descriptionFi: 'Koira laskettu irti suoraan 2 tuntia vanhan yöjäljen tuntumaan.',
    seed: 202402,
  },
  {
    id: 'HARE_JUMP_AND_DRIVE',
    nameFi: 'Jäniksen ylösotto ja ajo',
    descriptionFi: 'Koira lähestyy makuulla olevaa jänistä tuoretta jälkeä pitkin.',
    seed: 308813,
  },
  {
    id: 'BACKTRACK_LOSS',
    nameFi: 'Paluuperän aiheuttama hukka',
    descriptionFi: 'Kokenut jänis tekee paluuperän ja sivuloikan koiran edessä.',
    seed: 441104,
  },
  {
    id: 'ROAD_LOSS',
    nameFi: 'Metsätiellä syntyvä hukka',
    descriptionFi: 'Jänis nousee metsätielle, jossa haju haihtuu nopeasti.',
    seed: 550915,
  },
  {
    id: 'SOLVED_LOSS',
    nameFi: 'Onnistunut hukkatyöskentely',
    descriptionFi: 'Koira menettää jäljen tiheikön laidassa ja hakee sen takaisin.',
    seed: 663206,
  },
  {
    id: 'FAILED_LOSS',
    nameFi: 'Epäonnistunut hukkatyöskentely',
    descriptionFi: 'Sateinen keli ja pitkä tiejuoksu johtavat hukan katkeamiseen ja uuteen hakuun.',
    seed: 774307,
  },
  {
    id: 'DOG_RETURN',
    nameFi: 'Koiran palaaminen metsästäjälle',
    descriptionFi: 'Metsästäjä kutsuu kaukana hakevaa ja väsynyttä koiraa.',
    seed: 885408,
  },
];
