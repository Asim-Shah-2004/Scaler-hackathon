import type { StringKey } from './i18n'
import type { LessonTopic } from './types'

export type AnatomyModel = 'overview' | 'pelvis' | 'uterus' | 'cervix' | 'ovaries' | 'tubes' | 'bladder' | 'urinary' | 'placenta' | 'breast' | 'heart' | 'blood'
export type AnatomyFocus = 'uterus' | 'ovaries' | 'bladder'

export const anatomyModels: Record<AnatomyModel, StringKey> = {
  overview: 'anatomyPelvicOrgans', pelvis: 'anatomyPelvicBones', uterus: 'anatomyUterus', cervix: 'anatomyCervix',
  ovaries: 'anatomyOvaries', tubes: 'anatomyTubes', bladder: 'anatomyBladder', urinary: 'anatomyUrinaryTract',
  placenta: 'anatomyPlacenta', breast: 'anatomyBreast', heart: 'anatomyHeart', blood: 'anatomyBloodCell',
}

export const anatomyTopics: LessonTopic[] = [
  'pelvis', 'fibroids', 'cycle', 'pcos', 'endometriosis', 'anaemia', 'urinary', 'pregnancy', 'breast', 'screening', 'menopause',
]

type AnatomyTopic = {
  question: StringKey
  answer: StringKey
  inspect: StringKey
  followup: StringKey
  models: AnatomyModel[]
  source: [string, string]
}

const nci: AnatomyTopic['source'] = ['National Cancer Institute', 'https://training.seer.cancer.gov/anatomy/reproductive/female/']
const medline: AnatomyTopic['source'] = ['MedlinePlus', 'https://medlineplus.gov/uterinefibroids.html']

export const anatomyContent: Record<LessonTopic, AnatomyTopic> = {
  pelvis: { question: 'anatomyPelvisQuestion', answer: 'anatomyPelvisAnswer', inspect: 'anatomyPelvisInspect', followup: 'anatomyPelvisFollowup', models: ['overview', 'pelvis', 'bladder'], source: nci },
  fibroids: { question: 'anatomyFibroidQuestion', answer: 'lessonFibroidIntro', inspect: 'anatomyFibroidInspect', followup: 'anatomyFibroidFollowup', models: ['uterus', 'overview'], source: medline },
  cycle: { question: 'anatomyCycleQuestion', answer: 'lessonCycleIntro', inspect: 'anatomyCycleInspect', followup: 'lessonCyclePractice', models: ['uterus', 'ovaries', 'tubes'], source: ['Office on Women’s Health', 'https://womenshealth.gov/menstrual-cycle'] },
  pcos: { question: 'anatomyPcosQuestion', answer: 'lessonPcosIntro', inspect: 'anatomyPcosInspect', followup: 'lessonPcosPractice', models: ['ovaries', 'uterus'], source: ['WHO', 'https://www.who.int/news-room/fact-sheets/detail/polycystic-ovary-syndrome'] },
  endometriosis: { question: 'anatomyEndoQuestion', answer: 'lessonEndometriosisIntro', inspect: 'anatomyPelvisInspect', followup: 'lessonEndometriosisPractice', models: ['overview', 'uterus'], source: ['WHO', 'https://www.who.int/news-room/fact-sheets/detail/endometriosis'] },
  anaemia: { question: 'anatomyAnaemiaQuestion', answer: 'anatomyAnaemiaAnswer', inspect: 'anatomyAnaemiaInspect', followup: 'lessonAnaemiaPractice', models: ['blood', 'heart'], source: ['WHO', 'https://www.who.int/health-topics/anaemia'] },
  urinary: { question: 'anatomyUrinaryQuestion', answer: 'anatomyUrinaryAnswer', inspect: 'anatomyUrinaryInspect', followup: 'anatomyUrinaryFollowup', models: ['urinary', 'bladder'], source: ['NIDDK', 'https://www.niddk.nih.gov/health-information/urologic-diseases/urinary-tract-how-it-works'] },
  pregnancy: { question: 'anatomyPregnancyQuestion', answer: 'anatomyPregnancyAnswer', inspect: 'anatomyPregnancyInspect', followup: 'anatomyPregnancyFollowup', models: ['placenta'], source: ['MedlinePlus', 'https://medlineplus.gov/ency/article/002208.htm'] },
  breast: { question: 'anatomyBreastQuestion', answer: 'anatomyBreastAnswer', inspect: 'anatomyBreastInspect', followup: 'anatomyBreastFollowup', models: ['breast'], source: ['National Cancer Institute', 'https://www.cancer.gov/types/breast/breast-changes'] },
  screening: { question: 'anatomyScreeningQuestion', answer: 'anatomyScreeningAnswer', inspect: 'anatomyScreeningInspect', followup: 'anatomyScreeningFollowup', models: ['cervix', 'uterus'], source: ['National Cancer Institute', 'https://training.seer.cancer.gov/cervical-uterine/cervix/intro/'] },
  menopause: { question: 'anatomyMenopauseQuestion', answer: 'lessonMenopauseIntro', inspect: 'anatomyMenopauseInspect', followup: 'lessonMenopausePractice', models: ['ovaries', 'uterus'], source: ['WHO', 'https://www.who.int/news-room/fact-sheets/detail/menopause'] },
}
